import { redirect } from "next/navigation";
import type { ActorType } from "@/domain/auditoria";
import type { WorkPermit } from "@/domain/permisos";
import { adminRoleCode, providerSignerRoles } from "@/config/permisos";
import { get_session, type Session } from "@/lib/auth/sesion";
import { get_repositories } from "@/lib/data/proveedor_datos";

/** Quien crea o firma un permiso: empleado TFS o usuario de un proveedor. */
export interface PermitActor {
  actorType: ActorType;
  /** Número de empleado, o `P-<id de usuario>` para usuarios de proveedor (misma regla que la firma por PIN). */
  actorId: string;
  /** Proveedor del usuario; null para empleados. */
  providerId: string | null;
  providerUserId: number | null;
  /** ADMIN_HSEA: exento de la segregación de firmas de empleados TFS. */
  isAdmin?: boolean;
  roleCodes?: string[];
}

/** Pasos de firma que un usuario de proveedor puede firmar (siempre en permisos de su propia empresa). */
const providerSignableKeys: string[] = [...providerSignerRoles];

export async function require_permit_actor(): Promise<PermitActor> {
  const session = await get_session();
  if (!session) redirect("/login");
  return get_actor_from_session(session);
}

/** El actor de permisos que corresponde a una sesión iniciada. */
export function get_actor_from_session(session: Session): PermitActor {
  if (session.kind === "EMPLEADO") {
    return {
      actorType: "EMPLEADO",
      actorId: session.employeeNumber,
      providerId: null,
      providerUserId: null,
      isAdmin: session.roleCodes.includes(adminRoleCode),
      roleCodes: session.roleCodes,
    };
  }
  return {
    actorType: "USUARIO_PROVEEDOR",
    actorId: `P-${session.providerUserId}`,
    providerId: String(session.providerId),
    providerUserId: session.providerUserId,
    isAdmin: false,
    roleCodes: [],
  };
}

export function employee_actor(employeeNumber: string): PermitActor {
  return { actorType: "EMPLEADO", actorId: employeeNumber, providerId: null, providerUserId: null };
}

/** Tipo de actor a partir de su id (los ids de proveedor empiezan con `P-`). */
export function get_actor_type(actorId: string): ActorType {
  return actorId.startsWith("P-") ? "USUARIO_PROVEEDOR" : "EMPLEADO";
}

/** Los empleados ven todos los permisos; un proveedor, solo los de su empresa. */
export function can_access_permit(actor: PermitActor, permit: WorkPermit): boolean {
  return actor.actorType === "EMPLEADO" || (actor.providerId !== null && permit.providerId === actor.providerId);
}

export function filter_permits_for_actor(actor: PermitActor, permits: WorkPermit[]): WorkPermit[] {
  return permits.filter((permit) => can_access_permit(actor, permit));
}

export function can_sign_key(actor: PermitActor, key: string): boolean {
  return actor.actorType === "EMPLEADO" || providerSignableKeys.includes(key) || key.startsWith("participant_") || key.startsWith("executor_participant_");
}


/** Solo el creador o un empleado con permisos:crear, o un usuario activo del proveedor dueño, puede editar. */
export async function can_edit_permit(actor: PermitActor, permit: WorkPermit): Promise<boolean> {
  if (actor.actorType === "EMPLEADO") {
    if (permit.requestedByEmployeeNumber === actor.actorId) return true;
    return get_repositories().access.has_permission(actor.actorId, "permisos:crear");
  }
  if (actor.providerId === null || permit.providerId !== actor.providerId || actor.providerUserId === null) return false;
  const repositories = get_repositories();
  const [user, provider] = await Promise.all([
    repositories.providerUsers.get_user(actor.providerUserId),
    repositories.providers.get_provider(Number(actor.providerId)),
  ]);
  return user !== null && user.active && user.providerId === Number(actor.providerId) && provider?.status === "ACTIVO";
}

/** Solo ADMIN_HSEA y SUPERVISOR_HSEA pueden eliminar participantes de un JSA. */
export function can_remove_jsa_participants(actor: PermitActor): boolean {
  if (actor.actorType !== "EMPLEADO") return false;
  return (actor.roleCodes ?? []).some((code) => code === adminRoleCode || code === "SUPERVISOR_HSEA");
}

/** Solo ADMIN_HSEA, SUPERVISOR_HSEA y SERVICIO_MEDICO pueden evaluar ejecutantes. */
export function can_manage_executor_medical_evaluation(actor: PermitActor): boolean {
  if (actor.actorType !== "EMPLEADO") return false;
  return (actor.roleCodes ?? []).some((code) =>
    code === adminRoleCode || code === "SUPERVISOR_HSEA" || code === "SERVICIO_MEDICO"
  );
}
