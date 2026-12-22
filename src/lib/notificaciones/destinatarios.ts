import { get_self_approval_role, is_self_approved } from "@/config/tipos_permiso";
import { get_required_permission, providerSignerRoles, signerRolePermission, type PermissionCode } from "@/config/permisos";
import { stopSlug } from "@/config/observacion_stop";
import type { ExpectedSignature } from "@/config/notificaciones";
import type { Role, RoleAssignment, RoleScope } from "@/domain/acceso";
import type { NotificationRecipient } from "@/domain/notificaciones";
import type { Department, PermitArea } from "@/domain/organizacion";
import type { PermitParticipant } from "@/domain/contratistas";
import type { SignerRole, WorkPermit } from "@/domain/permisos";
import { does_scope_cover_area } from "@/lib/data/alcance";
import { list_current_assignments_once } from "@/lib/data/consultas_peticion";
import { get_repositories } from "@/lib/data/proveedor_datos";

function is_signer_role(key: string): key is SignerRole {
  return key in signerRolePermission;
}

function employee(employeeNumber: string): NotificationRecipient {
  return { kind: "EMPLEADO", id: employeeNumber };
}

function text_field(permit: WorkPermit, name: string): string {
  const value = permit.fields[name];
  return typeof value === "string" ? value.trim() : "";
}

/** Qué tan específico es un alcance: el subdepartamento es más específico que el departamento, y así hasta GLOBAL. */
const scopeSpecificity: Record<RoleScope, number> = { SUBDEPARTAMENTO: 3, DEPARTAMENTO: 2, LINEA_MANDO: 1, GLOBAL: 0 };

/** Reutiliza el resultado de la misma consulta mientras viva el mapa (una vista o una vuelta de recordatorios). */
function memoize<T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  let result = cache.get(key);
  if (!result) {
    result = load();
    cache.set(key, result);
  }
  return result;
}

/** Consultas que se repiten entre permisos y firmas al resolver destinatarios. */
export interface RecipientSources {
  /** Números de empleado activos autorizados a firmar el rol en el área. */
  list_eligible: (role: SignerRole, area: PermitArea, narrowScope: boolean) => Promise<string[]>;
  list_participants: (permitId: string) => Promise<PermitParticipant[]>;
}

export function create_recipient_sources(): RecipientSources {
  const eligibleCache = new Map<string, Promise<string[]>>();
  const participantsCache = new Map<string, Promise<PermitParticipant[]>>();
  return {
    list_eligible: (role, area, narrowScope) =>
      memoize(eligibleCache, `${role}|${area.departmentId}|${area.subdepartmentId}|${narrowScope}`, async () => {
        const eligible = await get_repositories().access.list_eligible_signers(role, area);
        const active = (eligible ?? []).filter((item) => item.active).map((item) => item.employeeNumber);
        return narrowScope ? keep_most_specific_scope(active, role, area) : active;
      }),
    list_participants: (permitId) =>
      memoize(participantsCache, permitId, () => get_repositories().participants.list_by_permit(permitId)),
  };
}

/**
 * Para saber qué puede firmar una sola persona: en lugar de traer a todos los autorizados, lee una vez sus roles
 * vigentes y resuelve cada rol y área en memoria (misma regla que `has_permission`). No sirve para enviar avisos.
 */
export function create_single_actor_sources(actorId: string): RecipientSources {
  let accessData: Promise<[RoleAssignment[], Role[], Department[]]> | null = null;
  const load_access = () => {
    const { access, organization } = get_repositories();
    return (accessData ??= Promise.all([
      list_current_assignments_once(actorId),
      access.list_roles(),
      organization.list_departments(),
    ]));
  };
  return {
    ...create_recipient_sources(),
    list_eligible: async (role, area) => {
      const permission = get_required_permission(role);
      // Los usuarios de proveedor (`P-<id>`) no tienen roles de empleado.
      if (!permission || actorId.startsWith("P-")) return [];
      const [assignments, roles, departments] = await load_access();
      const covering = filter_covering_assignments(assignments, roles, departments, permission, area);
      return covering.length > 0 ? [actorId] : [];
    },
  };
}

/** Asignaciones que otorgan el permiso y cuyo alcance cubre el área. */
function filter_covering_assignments(
  assignments: RoleAssignment[],
  roles: Role[],
  departments: Department[],
  permission: PermissionCode,
  area: PermitArea,
): RoleAssignment[] {
  const grantingRoleIds = new Set(roles.filter((item) => item.active && item.permissions.includes(permission)).map((item) => item.id));
  const commandLineOfArea = departments.find((department) => department.id === area.departmentId)?.commandLineId ?? null;
  return assignments.filter(
    (item) => grantingRoleIds.has(item.roleId) && does_scope_cover_area(item.scope, item, area, commandLineOfArea),
  );
}

/**
 * De los empleados autorizados a firmar el rol en el área, deja solo a quienes lo tienen con el alcance más
 * específico: si hay encargados del departamento (o subdepartamento) del permiso, no se avisa a quien lo
 * tiene por alcance de línea de mando o global; si no hay nadie, se avisa a los de alcance mayor.
 */
async function keep_most_specific_scope(employeeNumbers: string[], role: SignerRole, area: PermitArea): Promise<string[]> {
  const permission = get_required_permission(role);
  if (!permission || employeeNumbers.length < 2) return employeeNumbers;
  const { access, organization } = get_repositories();
  const [roles, departments, assignments] = await Promise.all([
    access.list_roles(),
    organization.list_departments(),
    access.list_current_assignments_by_employees(employeeNumbers),
  ]);
  const levels = new Map<string, number>(employeeNumbers.map((employeeNumber) => [employeeNumber, -1]));
  for (const item of filter_covering_assignments(assignments, roles, departments, permission, area)) {
    levels.set(item.employeeNumber, Math.max(levels.get(item.employeeNumber) ?? -1, scopeSpecificity[item.scope]));
  }
  const bestLevel = Math.max(...levels.values());
  return employeeNumbers.filter((employeeNumber) => levels.get(employeeNumber) === bestLevel);
}

/** Firma de autorización de un permiso que autoriza Field Service: le toca solo a quien lo elaboró. */
function is_self_approval_signature(permit: WorkPermit, key: string): boolean {
  return (
    is_self_approved(permit) &&
    key === get_self_approval_role(permit.permitTypeSlug) &&
    Boolean(permit.requestedByEmployeeNumber)
  );
}

/** Usuario de proveedor que solicitó el permiso, si lo hay. */
export function get_provider_requester(permit: WorkPermit): NotificationRecipient | null {
  const userId = permit.requestedByProviderUserId;
  return userId === null || userId === undefined ? null : { kind: "USUARIO_PROVEEDOR", id: `P-${userId}` };
}

/**
 * A quién avisar que falta una firma:
 *  - Roles con permiso (HSEA, responsable operativo, servicio médico, responsable de la ejecución): los
 *    empleados autorizados a firmarlo en el área del permiso, solo los del alcance más específico (primero
 *    los del departamento o subdepartamento del permiso; los de línea de mando o global solo si no hay nadie).
 *  - Roles que firma el proveedor (solicitante, contratista, ejecutor): el usuario de proveedor que solicitó el
 *    permiso, si lo hay.
 *  - Participantes del JSA: la persona ligada, si es empleado TFS.
 *  - STOP: el supervisor y el observado nombrados en el formato.
 *  - Solicitante: quien lo solicitó (empleado o usuario de proveedor).
 *  - JSA que autoriza Field Service: el responsable del trabajo es quien lo elaboró.
 * Los roles sin permiso ni persona nombrada (vigía, etc.) no tienen a quién avisar.
 */
async function resolve_recipients(
  permit: WorkPermit,
  key: string,
  narrowScope: boolean,
  sources: RecipientSources,
): Promise<NotificationRecipient[]> {
  if (key.startsWith("participant_")) {
    const position = Number(key.replace("participant_", ""));
    const linked = (await sources.list_participants(permit.id)).find(
      (item) => item.role === "participant" && item.position === position,
    );
    return linked?.participant.kind === "EMPLEADO" ? [employee(linked.participant.employeeNumber)] : [];
  }
  if (is_self_approval_signature(permit, key)) return [employee(permit.requestedByEmployeeNumber)];
  if (permit.permitTypeSlug === stopSlug) {
    const field = key === "observed" ? "observedEmployee" : key === "supervisor" ? "supervisorEmployee" : "";
    const employeeNumber = field ? text_field(permit, field) : "";
    return employeeNumber ? [employee(employeeNumber)] : [];
  }

  const recipients: NotificationRecipient[] = [];
  if (key === "requester" && permit.requestedByEmployeeNumber) recipients.push(employee(permit.requestedByEmployeeNumber));
  if ((providerSignerRoles as string[]).includes(key) && permit.providerId !== null) {
    const requester = get_provider_requester(permit);
    if (requester) recipients.push(requester);
  }
  if (is_signer_role(key) && permit.area) {
    const selected = await sources.list_eligible(key, permit.area, narrowScope);
    recipients.push(...selected.map(employee));
  }
  return recipients;
}

/**
 * Destinatarios de una firma pendiente. Se excluye a quien ya firmó otro paso del permiso (la segregación no
 * le dejaría firmar este) y a las personas indicadas en `excludeIds` (p. ej. quien acaba de actuar).
 * Con `narrowScope: false` se devuelven todos los que pueden firmar (para la vista de pendientes), no solo
 * los del alcance más específico a quienes se avisa.
 */
export async function resolve_signature_recipients(
  permit: WorkPermit,
  signature: ExpectedSignature,
  excludeIds: string[] = [],
  narrowScope = true,
  sources: RecipientSources = create_recipient_sources(),
): Promise<NotificationRecipient[]> {
  // Quien elaboró un JSA de Field Service suele haber firmado ya como participante y aun así le toca autorizarlo.
  const alreadySigned = new Set(
    is_self_approval_signature(permit, signature.key) ? [] : permit.signatures.map((item) => item.employeeNumber),
  );
  const unique = new Map((await resolve_recipients(permit, signature.key, narrowScope, sources)).map((item) => [item.id, item]));
  return [...unique.values()].filter((item) => !alreadySigned.has(item.id) && !excludeIds.includes(item.id));
}
