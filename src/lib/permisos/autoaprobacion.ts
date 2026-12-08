import type { WorkPermit } from "@/domain/permisos";
import { fieldServiceRoleCode } from "@/config/permisos";
import { get_self_approval_role } from "@/config/tipos_permiso";
import type { PermitActor } from "./actor";

/** ¿El actor es un empleado con el rol Field Service (FISE)? */
export function is_field_service_actor(actor: PermitActor): boolean {
  return actor.actorType === "EMPLEADO" && (actor.roleCodes ?? []).includes(fieldServiceRoleCode);
}

/**
 * Marca el permiso como autoautorizado por Field Service si lo elabora un FISE y el formato lo admite.
 * La regla queda fija en `fields.selfApprovalFise` aunque después cambie el rol de la persona.
 */
export function apply_self_approval(
  permitTypeSlug: string,
  fields: WorkPermit["fields"],
  actor: PermitActor,
): boolean {
  if (get_self_approval_role(permitTypeSlug) === null || !is_field_service_actor(actor)) return false;
  fields.selfApprovalFise = true;
  return true;
}
