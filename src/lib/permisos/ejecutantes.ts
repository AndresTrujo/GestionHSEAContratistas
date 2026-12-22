import { es } from "@/config/mensajes/es";
import type { ActorIdentity } from "@/domain/acceso";
import { resolve_green_until } from "@/lib/data/semaforo";
import type { ParticipantRef, Semaphore } from "@/domain/contratistas";
import type { Employee } from "@/domain/organizacion";
import { workTypes, type WorkTypeCode } from "@/config/documentos_contratista";
import { is_permit_author, is_self_approved } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import type { PermitActor } from "./actor";

/** Colaborador de un proveedor que puede elegirse como ejecutante. */
export interface ExecutorOption {
  id: number;
  name: string;
  semaphore: Semaphore | null;
  workTypes: WorkTypeCode[];
  /** Solo en el paquete sin conexión: ver `resolve_green_until`. */
  greenUntil?: string | null;
}

export interface ExecutorProviderOption {
  id: number;
  name: string;
  staff: ExecutorOption[];
}

export interface ExecutorFormOptions {
  providers: ExecutorProviderOption[];
  /** Usuario de proveedor: su empresa está fija y no puede elegir otra. */
  fixedProviderId: number | null;
}

/** Empleado TFS que puede elegirse como participante. */
export interface TfsEmployeeOption {
  employeeNumber: string;
  name: string;
  job: string;
  department: string;
}

/**
 * Códigos de error (`?error=`) de la selección de ejecutantes y de participantes, en español. El texto vive en
 * `mensajes` (`participantErrors` y `executors.errors`); este mapa queda para las páginas que aún no usan el traductor.
 */
export const executorErrorMessages: Record<string, string> = {
  ...es.participantErrors,
  ...es.executors.errors,
};

/**
 * Personal del proveedor que se puede elegir: sin quienes tienen su cuenta eliminada (inactiva), igual que en el
 * listado de personal. Los que nunca tuvieron cuenta sí se incluyen.
 */
async function list_selectable_staff(providerId: number) {
  const { providerEmployees, providerUsers } = get_repositories();
  const [staff, hiddenEmployeeIds] = await Promise.all([
    providerEmployees.list_employees(providerId),
    providerUsers.list_employee_ids_with_inactive_account(providerId),
  ]);
  const hiddenIds = new Set(hiddenEmployeeIds);
  return staff.filter((member) => !hiddenIds.has(member.id));
}

function get_full_name(parts: (string | null)[]): string {
  return parts.filter((part): part is string => Boolean(part)).join(" ");
}

function has_executor_gap(names: string[], startPosition: number): boolean {
  let foundEmpty = false;
  for (let index = startPosition; index < names.length; index += 1) {
    if (!names[index]) foundEmpty = true;
    else if (foundEmpty) return true;
  }
  return false;
}

function read_field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function read_dynamic_count(formData: FormData, field: string, fallback: number): number {
  const raw = read_field(formData, field);
  const count = Number(raw);
  return raw && Number.isInteger(count) && count >= fallback && count <= 100 ? count : fallback;
}

interface TfsPerson {
  employeeNumber: string;
  name: string;
  job: string;
}

/** Empleado TFS activo a partir de su número (el que envía el selector); null si no existe o está inactivo. */
export async function resolve_tfs_employee(employeeNumber: string): Promise<TfsPerson | null> {
  return to_tfs_person(await get_repositories().employees.find_by_number(employeeNumber));
}

function to_tfs_person(employee: Employee | null | undefined): TfsPerson | null {
  if (!employee || !employee.active) return null;
  return {
    employeeNumber: employee.employeeNumber,
    name: get_full_name([employee.firstName, employee.middleName, employee.paternalSurname, employee.maternalSurname]),
    job: employee.jobTitle,
  };
}

/** Empleados TFS elegidos en los campos `<prefix>1..n` del formulario, en una sola consulta, por número de empleado. */
async function load_selected_employees(formData: FormData, prefix: string, count: number): Promise<Map<string, Employee>> {
  const selected = Array.from({ length: count }, (_, index) => read_field(formData, `${prefix}${index + 1}`)).filter(Boolean);
  const employees = selected.length > 0 ? await get_repositories().employees.list_by_numbers(selected) : [];
  return new Map(employees.map((employee) => [employee.employeeNumber, employee]));
}

/** Colaborador activo de un proveedor activo (con su proveedor); null si no existe o no pertenece a ese proveedor. */
export async function resolve_provider_staff(
  providerId: string,
  staffId: string,
): Promise<{ providerId: number; providerName: string; staffId: number; name: string; job: string } | null> {
  const id = Number(providerId);
  if (!Number.isSafeInteger(id)) return null;
  const provider = await get_repositories().providers.get_provider(id);
  if (!provider || provider.status !== "ACTIVO") return null;
  const member = (await list_selectable_staff(provider.id)).find((candidate) => String(candidate.id) === staffId);
  if (!member) return null;
  return {
    providerId: provider.id,
    providerName: provider.name,
    staffId: member.id,
    name: get_full_name([member.firstName, member.middleName, member.paternalSurname, member.maternalSurname]),
    job: member.jobTitle,
  };
}

/** Proveedores y colaboradores entre los que se puede elegir: un usuario de proveedor ve solo su empresa. */
export async function load_executor_options(actor: PermitActor): Promise<ExecutorFormOptions> {
  const { providers, providerEmployees, providerUsers } = get_repositories();
  const fixedProviderId = actor.providerId === null ? null : Number(actor.providerId);
  const candidates =
    fixedProviderId === null
      ? await providers.list_providers({ status: "ACTIVO" })
      : [await providers.get_provider(fixedProviderId)].filter((provider) => provider !== null);

  // Un número fijo de consultas para todos los proveedores, en lugar de varias por proveedor.
  const providerIds = candidates.map((provider) => provider.id);
  const [allStaff, hiddenEmployeeIds, semaphoreLevels] = await Promise.all([
    providerEmployees.list_employees_by_providers(providerIds),
    providerUsers.list_employee_ids_with_inactive_account_by_providers(providerIds),
    providerEmployees.list_semaphore_levels(providerIds),
  ]);
  // Quien tiene su cuenta eliminada (inactiva) no se puede elegir, igual que en `list_selectable_staff`.
  const hiddenIds = new Set(hiddenEmployeeIds);
  const semaphoreById = new Map(semaphoreLevels.map((item) => [item.providerEmployeeId, item.semaphore]));
  const result = candidates.map((provider) => ({
    id: provider.id,
    name: provider.name,
    staff: allStaff
      .filter((member) => member.providerId === provider.id && !hiddenIds.has(member.id))
      .map((member) => ({
        id: member.id,
        name: get_full_name([member.firstName, member.middleName, member.paternalSurname, member.maternalSurname]),
        semaphore: semaphoreById.get(member.id) ?? null,
        workTypes: member.workTypes,
      })),
  }));
  return { providers: result, fixedProviderId };
}

export interface ReadExecutors {
  ok: true;
  /** Proveedor del trabajo; null si lo ejecuta personal TFS. */
  providerId: string | null;
  /** Nombre de cada posición (cadena vacía si no se usa). */
  names: string[];
  /** Colaboradores de proveedor elegidos, para registrarlos como participantes del permiso. */
  providerParticipants: { position: number; providerEmployeeId: number }[];
  /** Personas ligadas por posición, tanto empleados TFS como colaboradores de proveedor. */
  executorParticipants: { position: number; participant: ParticipantRef }[];
}

/**
 * Lee y valida los ejecutantes del formulario. Con proveedor, cada uno debe ser un colaborador activo suyo, en
 * semáforo VERDE (examen médico y demás documentos aprobados y vigentes) y con declarado el tipo de trabajo del
 * permiso, para que su DC-3 esté entre lo verificado. Sin proveedor, son nombres de personal TFS.
 */
export async function read_executors(
  formData: FormData,
  actor: PermitActor,
  permitTypeSlug: string,
  maxExecutors: number,
  startPosition = 0,
): Promise<ReadExecutors | { ok: false; errorCode: string }> {
  const rawProvider = actor.providerId ?? (String(formData.get("providerId") ?? "").trim() || null);
  maxExecutors = read_dynamic_count(formData, "executorCount", maxExecutors);
  const names: string[] = Array.from({ length: maxExecutors }, () => "");

  const executorParticipants: { position: number; participant: ParticipantRef }[] = [];

  if (rawProvider === null) {
    const used = new Set<string>();
    const selected = await load_selected_employees(formData, "executorTfs", maxExecutors);
    for (let position = 1; position <= maxExecutors; position += 1) {
      const employeeNumber = read_field(formData, `executorTfs${position}`);
      if (employeeNumber) {
        const person = to_tfs_person(selected.get(String(Number(employeeNumber))));
        if (!person || used.has(person.employeeNumber)) return { ok: false, errorCode: "executor_tfs" };
        used.add(person.employeeNumber);
        names[position - 1] = person.name;
        executorParticipants.push({ position, participant: { kind: "EMPLEADO", employeeNumber: person.employeeNumber } });
        continue;
      }
      // Compatibilidad: nombre escrito a mano.
      names[position - 1] = read_field(formData, `executor${position}`);
    }
    if (has_executor_gap(names, startPosition)) return { ok: false, errorCode: "executor_order" };
    return { ok: true, providerId: null, names, providerParticipants: [], executorParticipants };
  }

  const providerId = Number(rawProvider);
  const { providers, providerEmployees } = get_repositories();
  const provider = Number.isSafeInteger(providerId) ? await providers.get_provider(providerId) : null;
  if (!provider || provider.status !== "ACTIVO") return { ok: false, errorCode: "executor_provider" };

  const [staff, semaphores] = await Promise.all([
    list_selectable_staff(provider.id),
    providerEmployees.list_semaphore_levels([provider.id]),
  ]);
  const requiredWorkType = workTypes.find((type) => type.permitTypeSlug === permitTypeSlug)?.code ?? null;
  const providerParticipants: { position: number; providerEmployeeId: number }[] = [];

  for (let position = 1; position <= maxExecutors; position += 1) {
    const value = formData.get(`executorEmployee${position}`);
    const raw = typeof value === "string" ? value.trim() : "";
    if (!raw) continue;

    const member = staff.find((candidate) => String(candidate.id) === raw);
    if (!member) return { ok: false, errorCode: "executor_invalid" };
    if (providerParticipants.some((item) => item.providerEmployeeId === member.id)) {
      return { ok: false, errorCode: "executor_invalid" };
    }
    const semaphore = semaphores.find((item) => item.providerEmployeeId === member.id)?.semaphore;
    if (semaphore !== "VERDE") return { ok: false, errorCode: "executor_not_green" };
    if (requiredWorkType !== null && !member.workTypes.includes(requiredWorkType)) {
      return { ok: false, errorCode: "executor_work_type" };
    }
    names[position - 1] = get_full_name([member.firstName, member.middleName, member.paternalSurname, member.maternalSurname]);
    providerParticipants.push({ position, providerEmployeeId: member.id });
    executorParticipants.push({ position, participant: { kind: "EMPLEADO_PROVEEDOR", providerEmployeeId: member.id } });
  }
  if (has_executor_gap(names, startPosition)) return { ok: false, errorCode: "executor_order" };
  return { ok: true, providerId: String(provider.id), names, providerParticipants, executorParticipants };
}

export interface JsaParticipantRow {
  position: number;
  name: string;
  job: string;
  company: string;
  /** Persona ligada (empleado TFS o colaborador de proveedor); null si se capturó solo el texto. */
  link: ParticipantRef | null;
}

export interface ReadJsaParticipants {
  ok: true;
  providerId: string | null;
  rows: JsaParticipantRow[];
}

/**
 * Participantes del JSA. Cada uno puede ligarse a un colaborador del proveedor (en semáforo VERDE) o a un empleado
 * TFS por su número; al ligarse, nombre, puesto y compañía salen de su registro. Sin liga, valen los textos escritos.
 */
export async function read_jsa_participants(
  formData: FormData,
  actor: PermitActor,
  maxParticipants: number,
  /** Día del trabajo de un JSA atrasado capturado sin conexión: el semáforo verde se exige a esa fecha. */
  pastWorkDay: string | null = null,
): Promise<ReadJsaParticipants | { ok: false; errorCode: string }> {
  const rawProvider = actor.providerId ?? (read_field(formData, "providerId") || null);
  maxParticipants = read_dynamic_count(formData, "participantCount", maxParticipants);
  const { providers, providerEmployees, organization } = get_repositories();

  let provider: Awaited<ReturnType<typeof providers.get_provider>> = null;
  let staff: Awaited<ReturnType<typeof providerEmployees.list_employees>> = [];
  let semaphores: Awaited<ReturnType<typeof providerEmployees.list_semaphores>> = [];
  if (rawProvider !== null) {
    const providerId = Number(rawProvider);
    provider = Number.isSafeInteger(providerId) ? await providers.get_provider(providerId) : null;
    if (!provider || provider.status !== "ACTIVO") return { ok: false, errorCode: "participant_provider" };
    [staff, semaphores] = await Promise.all([
      list_selectable_staff(provider.id),
      providerEmployees.list_semaphores(provider.id),
    ]);
  }
  const departments = await organization.list_departments();
  const selectedEmployees = await load_selected_employees(formData, "participantEmployee", maxParticipants);

  const rows: JsaParticipantRow[] = [];
  const usedStaff = new Set<number>();
  for (let position = 1; position <= maxParticipants; position += 1) {
    const staffId = read_field(formData, `participantStaff${position}`);
    const employeeNumber = read_field(formData, `participantEmployee${position}`);

    if (staffId && provider) {
      const member = staff.find((candidate) => String(candidate.id) === staffId);
      if (!member || usedStaff.has(member.id)) return { ok: false, errorCode: "participant_invalid" };
      const semaphore = semaphores.find(
        (item) => item.subject.kind === "EMPLEADO_PROVEEDOR" && item.subject.providerEmployeeId === member.id,
      );
      const greenUntil = pastWorkDay && semaphore ? resolve_green_until(semaphore.requirements) : null;
      const wasGreen = pastWorkDay !== null && greenUntil !== null && pastWorkDay <= greenUntil;
      if (semaphore?.semaphore !== "VERDE" && !wasGreen) return { ok: false, errorCode: "participant_not_green" };
      usedStaff.add(member.id);
      rows.push({
        position,
        name: get_full_name([member.firstName, member.middleName, member.paternalSurname, member.maternalSurname]),
        job: member.jobTitle,
        company: provider.name,
        link: { kind: "EMPLEADO_PROVEEDOR", providerEmployeeId: member.id },
      });
      continue;
    }

    if (employeeNumber) {
      const employee = selectedEmployees.get(String(Number(employeeNumber)));
      if (!employee || !employee.active) return { ok: false, errorCode: "participant_employee" };
      rows.push({
        position,
        name: get_full_name([employee.firstName, employee.middleName, employee.paternalSurname, employee.maternalSurname]),
        job: employee.jobTitle,
        company: departments.find((department) => department.id === employee.departmentId)?.name ?? "TFS",
        link: { kind: "EMPLEADO", employeeNumber: employee.employeeNumber },
      });
      continue;
    }

    const name = read_field(formData, `participant${position}Name`);
    if (!name) continue;
    rows.push({
      position,
      name,
      job: read_field(formData, `participant${position}Job`),
      company: read_field(formData, `participant${position}Company`),
      link: null,
    });
  }
  return { ok: true, providerId: provider ? String(provider.id) : null, rows };
}

/**
 * ¿Puede esta persona firmar la posición de participante? Si está ligado a un empleado TFS, solo ese empleado; si lo
 * está a un colaborador de proveedor, un usuario de su proveedor (muchos colaboradores no tienen cuenta propia).
 * Un participante sin liga (solo texto) lo firma quien sea, como antes. El ADMIN_HSEA puede firmar por cualquiera.
 */
export async function can_sign_participant(actor: PermitActor, permitId: string, position: number, role: "participant" | "executor" = "participant"): Promise<boolean> {
  if (actor.isAdmin) return true;
  const { participants, providerEmployees, permits } = get_repositories();
  // Permiso autoautorizado por Field Service: su autor recaba en su dispositivo la firma de todos los
  // participantes y ejecutantes (D4).
  if (actor.actorType === "EMPLEADO") {
    const permit = await permits.get_by_id(permitId);
    if (permit && is_self_approved(permit) && is_permit_author(permit, actor.actorId)) return true;
  }
  const linked = (await participants.list_by_permit(permitId)).find(
    (item) => item.role === role && item.position === position,
  );
  if (!linked) return true;
  if (linked.participant.kind === "EMPLEADO") {
    return actor.actorType === "EMPLEADO" && actor.actorId === linked.participant.employeeNumber;
  }
  if (actor.actorType !== "USUARIO_PROVEEDOR" || actor.providerId === null) return false;
  const member = await providerEmployees.get_employee(linked.participant.providerEmployeeId);
  return member !== null && String(member.providerId) === actor.providerId;
}

/** Registra como participantes (función "participant") a los ligados del JSA ya guardado. */
export async function register_jsa_participants(
  permitId: string,
  participants: ReadJsaParticipants,
  actor: PermitActor,
): Promise<void> {
  const { participants: repository } = get_repositories();
  for (const row of participants.rows) {
    if (!row.link) continue;
    await repository.add_participant(
      { permitId, role: "participant", position: row.position, participant: row.link },
      to_actor_identity(actor),
    );
  }
}

/** Da de baja (con auditoría) a los participantes ligados del JSA en las posiciones indicadas. */
export async function remove_jsa_participants(permitId: string, positions: number[], actor: PermitActor): Promise<void> {
  if (positions.length === 0) return;
  const { participants: repository } = get_repositories();
  for (const linked of await repository.list_by_permit(permitId)) {
    if (linked.role === "participant" && positions.includes(linked.position)) {
      await repository.remove_participant(linked.id, to_actor_identity(actor));
    }
  }
}

function to_actor_identity(actor: PermitActor): ActorIdentity {
  return actor.actorType === "USUARIO_PROVEEDOR" && actor.providerUserId !== null
    ? { kind: "USUARIO_PROVEEDOR", providerUserId: actor.providerUserId }
    : { kind: "EMPLEADO", employeeNumber: actor.actorId };
}

/** Registra a los colaboradores elegidos como participantes (función "executor") del permiso ya guardado. */
export async function register_executor_participants(
  permitId: string,
  executors: ReadExecutors,
  actor: PermitActor,
): Promise<void> {
  const { participants } = get_repositories();
  for (const item of executors.executorParticipants) {
    await participants.add_participant(
      {
        permitId,
        role: "executor",
        position: item.position,
        participant: item.participant,
      },
      to_actor_identity(actor),
    );
  }
}
