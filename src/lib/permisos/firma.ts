import { createHash } from "node:crypto";
import type { SignerIdentity } from "@/domain/acceso";
import type { PermitSignature, SignerRole, WorkPermit } from "@/domain/permisos";
import { hseaDepartmentName } from "@/config/permisos";
import {
  find_permit_type,
  get_self_approval_role,
  is_next_approval_signature,
  is_permit_author,
  is_self_approved,
} from "@/config/tipos_permiso";
import { get_employee_full_name } from "@/lib/data/identidad";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { fieldServiceDepartmentName } from "@/lib/sin_conexion/paquete";
import type { PermitActor } from "./actor";
import { is_field_service_actor } from "./autoaprobacion";
import { is_provider_only_signature } from "./firma_proveedor";

export type SignStepResult =
  | { ok: true; signature: PermitSignature }
  | { ok: false; errorCode: string };

function to_signer(actor: PermitActor): SignerIdentity {
  return actor.actorType === "USUARIO_PROVEEDOR" && actor.providerUserId !== null
    ? { kind: "USUARIO_PROVEEDOR", providerUserId: actor.providerUserId }
    : { kind: "EMPLEADO", employeeNumber: actor.actorId };
}

/** sha256 del contenido del permiso al firmar: deja constancia de qué se firmó. */
function hash_permit_content(permit: WorkPermit): string {
  const content = JSON.stringify(Object.entries(permit.fields).sort(([first], [second]) => first.localeCompare(second)));
  return createHash("sha256").update(content).digest("hex");
}

/** ¿Es un empleado TFS activo del departamento HSEA? */
async function is_hsea_employee(actor: PermitActor): Promise<boolean> {
  if (actor.actorType !== "EMPLEADO") return false;
  const { employees, organization } = get_repositories();
  const [employee, departments] = await Promise.all([employees.find_by_number(actor.actorId), organization.list_departments()]);
  if (!employee || !employee.active) return false;
  const hsea = departments.find((department) => department.name.trim().toUpperCase() === hseaDepartmentName);
  return hsea !== undefined && employee.departmentId === hsea.id;
}

/**
 * ¿Es un Field Service (rol FISE) del departamento "Servicio en campo" firmando un permiso que él mismo
 * elaboró? En ese caso su firma de rol no depende del área de trabajo elegida en el permiso.
 */
async function is_field_service_author(actor: PermitActor, permit: WorkPermit): Promise<boolean> {
  if (!is_field_service_actor(actor) || !is_permit_author(permit, actor.actorId)) return false;
  const { employees, organization } = get_repositories();
  const [employee, departments] = await Promise.all([employees.find_by_number(actor.actorId), organization.list_departments()]);
  if (!employee || !employee.active) return false;
  const fieldService = departments.find((department) => department.name.trim() === fieldServiceDepartmentName);
  return fieldService !== undefined && employee.departmentId === fieldService.id;
}

function is_signer_role(permit: WorkPermit, key: string): key is SignerRole {
  const permitType = find_permit_type(permit.permitTypeSlug);
  return permitType !== undefined && (permitType.signerRoles as string[]).includes(key);
}

/**
 * Firma un paso del formato sin PIN. Si el paso es un rol del permiso (executor, hsea…), se registra en
 * `firmas_permiso` con autorización por rol, alcance de área y segregación; si no (verificaciones,
 * revalidaciones, participantes), solo se verifica el PIN. Debe llamarse cuando el resto de las
 * validaciones ya pasó: la firma de rol es irreversible.
 * Devuelve la firma para el arreglo del formato, o el código de error (`firma_<motivo>`).
 */
export async function sign_step(
  actor: PermitActor,
  permit: WorkPermit,
  key: string,
  image: string,
  offline?: OfflineSignatureInfo,
): Promise<SignStepResult> {
  const result = await sign_step_core(actor, permit, key, image, offline);
  if (!result.ok || !offline) return result;
  // Firma recabada sin conexión: se conserva la hora del dispositivo y quién operó el dispositivo.
  return { ok: true, signature: { ...result.signature, capturedAt: offline.capturedAt, origin: "offline", capturedBy: offline.capturedBy } };
}

/** Datos de una firma recabada sin conexión. */
export interface OfflineSignatureInfo {
  capturedAt: string;
  capturedBy: string;
}

async function sign_step_core(
  actor: PermitActor,
  permit: WorkPermit,
  key: string,
  image: string,
  offline?: OfflineSignatureInfo,
): Promise<SignStepResult> {
  const repositories = get_repositories();
  const signer = to_signer(actor);

  // La autorización solo puede avanzar de responsable de ejecución a responsable del área y después a HSE.
  if (!is_next_approval_signature(permit, key)) {
    return { ok: false, errorCode: "order" };
  }

  // Si lo solicitó un proveedor, el responsable de la tarea solo lo firma un colaborador de ese proveedor.
  if (actor.actorType === "EMPLEADO" && is_provider_only_signature(permit, key)) {
    return { ok: false, errorCode: "firma_SOLO_COLABORADOR_PROVEEDOR" };
  }

  // Permiso autoautorizado por Field Service: la firma que lo autoriza es solo del autor.
  const selfApproved = is_self_approved(permit);
  const isAuthor = actor.actorType === "EMPLEADO" && is_permit_author(permit, actor.actorId);
  if (selfApproved && key === get_self_approval_role(permit.permitTypeSlug) && !isAuthor) {
    return { ok: false, errorCode: "firma_SOLO_AUTOR_FISE" };
  }
  // Pasos posteriores a la autorización (verificaciones, vigía y cierre de confinados): el autor los firma
  // como las autorizaciones, sin la autorización por rol (D9). Un permiso normal conserva sus reglas.
  const authorStep =
    selfApproved &&
    isAuthor &&
    key !== get_self_approval_role(permit.permitTypeSlug) &&
    (key.startsWith("verification_") || key === "lookout" || key === "hsea");

  if (!is_signer_role(permit, key) || authorStep) {
    // Las verificaciones durante el trabajo las firma cualquier empleado TFS del departamento HSEA
    // (o, si el permiso lo autorizó Field Service, su autor).
    if (key.startsWith("verification_") && !authorStep && !(await is_hsea_employee(actor))) {
      return { ok: false, errorCode: "firma_NO_ES_HSEA" };
    }
    const employee = actor.actorType === "EMPLEADO"
      ? await repositories.employees.find_by_number(actor.actorId)
      : null;
    return {
      ok: true,
      signature: {
        key,
        employeeNumber: actor.actorId,
        employeeName: employee ? get_employee_full_name(employee) : undefined,
        signedAt: new Date().toISOString(),
        image,
      },
    };
  }

  if (!permit.area) return { ok: false, errorCode: "firma_SIN_AREA" };
  const result = await repositories.signatures.sign_permit({
    permitId: permit.id,
    permitTypeSlug: permit.permitTypeSlug,
    role: key,
    signer,
    area: permit.area,
    ...((await is_field_service_author(actor, permit)) ? { skipAreaScope: true } : {}),
    image,
    documentHash: hash_permit_content(permit),
    ...(offline ? { capture: offline } : {}),
  });
  if (!result.ok) return { ok: false, errorCode: `firma_${result.reason}` };
  return {
    ok: true,
    signature: { key, employeeNumber: actor.actorId, employeeName: result.signature.signerName, signedAt: result.signature.signedAt, image },
  };
}
