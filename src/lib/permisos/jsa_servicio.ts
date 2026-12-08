import {
  get_jsa_participants,
  get_jsa_required_approvals,
  get_participant_key,
  is_jsa_self_approved,
  jsaMaxParticipants,
  jsaSlug,
} from "@/config/jsa";
import { fieldServiceRoleCode } from "@/config/permisos";
import type { WorkPermit } from "@/domain/permisos";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_year_mx } from "@/lib/data/identidad";
import { notify_permit_created, notify_permit_signed } from "@/lib/notificaciones/avisos";
import { can_access_permit, can_sign_key, type PermitActor } from "./actor";
import { read_permit_area } from "./area";
import { find_jsa_certification_issues } from "./certificaciones_jsa";
import { can_sign_participant, read_jsa_participants, register_jsa_participants } from "./ejecutantes";
import { sign_step, type OfflineSignatureInfo } from "./firma";
import { parse_jsa_content } from "./jsa_contenido";
import { resolve_requester_unit } from "./unidad_solicitante";

/**
 * Núcleo de la creación y la firma del JSA, sin `redirect` ni `revalidatePath`: devuelve el resultado para que
 * lo traduzca quien llama (las server actions de `jsa_acciones.ts` a una redirección; la sincronización de
 * capturas sin conexión a una respuesta JSON). Las reglas son las mismas en ambos casos.
 */

const pngDataUrlPrefix = "data:image/png;base64,";
const maxSignatureLength = 300_000;

export type CreateJsaResult =
  | { ok: true; permit: WorkPermit }
  /** `errorCode` es el mismo código que usa `?error=` en el formulario. */
  | { ok: false; errorCode: string };

/** Datos de una captura hecha sin conexión que se está sincronizando. */
export interface OfflineCreateOptions {
  clientId: string;
  deviceId: string;
  capturedAt: string;
  provisionalFolio: string | null;
  dataVersion: string | null;
  /** La hora del dispositivo difiere de la del servidor más de lo razonable. */
  clockSkew: boolean;
}

export async function create_jsa_record(
  formData: FormData,
  actor: PermitActor,
  offline?: OfflineCreateOptions,
): Promise<CreateJsaResult> {
  const employeeNumber = actor.actorId;
  const repositories = get_repositories();

  const content = parse_jsa_content(formData);
  if (!content.ok) return content;
  // Lo elegido en el selector si es una opción permitida; si no, el de su perfil.
  const company = await resolve_requester_unit(formData, "company");
  if (!company) return { ok: false, errorCode: "incomplete" };
  const fields: WorkPermit["fields"] = { ...content.fields, company };

  // Respaldo del aviso del formulario: sin las certificaciones del trabajo no se crea el JSA.
  const certificationTrace = { relaxed: false };
  const certificationIssues = await find_jsa_certification_issues(formData, actor, {
    capturedAt: offline?.capturedAt,
    trace: certificationTrace,
  });
  if (certificationIssues.length > 0) return { ok: false, errorCode: "certifications" };
  if (certificationTrace.relaxed) fields.certificationChangedAfterCapture = true;

  const participants = await read_jsa_participants(formData, actor, jsaMaxParticipants);
  if (!participants.ok) return { ok: false, errorCode: participants.errorCode };
  for (const row of participants.rows) {
    fields[`participant${row.position}Name`] = row.name;
    fields[`participant${row.position}Job`] = row.job;
    fields[`participant${row.position}Company`] = row.company;
  }
  if (participants.rows.length === 0) return { ok: false, errorCode: "incomplete" };
  fields.participantCount = Math.max(jsaMaxParticipants, ...participants.rows.map((row) => row.position));

  const selectedArea = await read_permit_area(formData);
  if (!selectedArea) return { ok: false, errorCode: "incomplete" };
  const existing = await repositories.permits.list_by_type(jsaSlug);
  const year = get_year_mx();
  fields.folio = `JSA-${year}-${String(existing.length + 1).padStart(4, "0")}`;

  // Field Service autoriza su propio JSA. Se fija ahora (trazabilidad): cambiar el rol después no altera el flujo.
  const selfApproval = actor.actorType === "EMPLEADO" && (actor.roleCodes ?? []).includes(fieldServiceRoleCode);
  if (selfApproval) fields.selfApprovalFise = true;

  const now = new Date().toISOString();
  const permit = await repositories.permits.save({
    id: crypto.randomUUID(),
    permitTypeSlug: jsaSlug,
    status: "submitted",
    requestedByEmployeeNumber: actor.actorType === "EMPLEADO" ? employeeNumber : "",
    requestedByProviderUserId: actor.providerUserId,
    providerId: participants.providerId,
    area: selectedArea.area,
    signatures: [],
    fields,
    createdAt: now,
    createdBy: employeeNumber,
    updatedAt: now,
    updatedBy: employeeNumber,
    ...(offline
      ? {
          offline: {
            clientId: offline.clientId,
            deviceId: offline.deviceId,
            capturedAt: offline.capturedAt,
            syncedAt: now,
            provisionalFolio: offline.provisionalFolio,
            dataVersion: offline.dataVersion,
          },
        }
      : {}),
  });

  await register_jsa_participants(permit.id, participants, actor);
  await repositories.audit.append_event({
    entityType: "permisos_trabajo",
    entityId: permit.id,
    action: "crear",
    actorType: actor.actorType,
    actorId: employeeNumber,
    occurredAt: now,
    details: offline
      ? {
          folio: String(fields.folio),
          steps: content.stepCount,
          selfApprovalFise: selfApproval,
          origin: "offline",
          capturedAt: offline.capturedAt,
          syncedAt: now,
          deviceId: offline.deviceId,
          clientId: offline.clientId,
          provisionalFolio: offline.provisionalFolio,
          dataVersion: offline.dataVersion,
          clockSkew: offline.clockSkew,
          certificationChangedAfterCapture: certificationTrace.relaxed,
        }
      : { folio: String(fields.folio), steps: content.stepCount, selfApprovalFise: selfApproval },
  });
  notify_permit_created(permit, employeeNumber);
  return { ok: true, permit };
}

export type SignJsaResult =
  | { ok: true; permit: WorkPermit }
  /** El permiso no existe, no es un JSA o no lo puede ver: se regresa a la lista. */
  | { ok: false; target: "list" }
  /** Se regresa al detalle del JSA, con el código de `?error=` si lo hay. */
  | { ok: false; target: "detail"; permitId: string; errorCode: string | null };

/** Firma de aprobación (responsable del trabajo, del área, HSE) o de un participante. */
export async function sign_jsa_record(
  permitId: string,
  key: string,
  image: string,
  actor: PermitActor,
  offline?: OfflineSignatureInfo,
): Promise<SignJsaResult> {
  const employeeNumber = actor.actorId;
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(permitId);
  if (!permit || permit.fields.deletedAt || permit.permitTypeSlug !== jsaSlug || !can_access_permit(actor, permit)) {
    return { ok: false, target: "list" };
  }
  const back = (errorCode: string | null = null): SignJsaResult => ({ ok: false, target: "detail", permitId: permit.id, errorCode });

  if (!can_sign_key(actor, key)) return back("role");
  // En un JSA de Field Service, las firmas del responsable del área y de HSE no se piden ni se aceptan.
  const requiredApprovals = get_jsa_required_approvals(permit);
  const isApprovalKey = requiredApprovals.some((item) => item.key === key);
  const isParticipantKey = get_jsa_participants(permit).some(
    (participant) => get_participant_key(participant.position) === key,
  );
  if (!isApprovalKey && !isParticipantKey) return back();
  // Cada apartado del JSA admite una sola firma, tanto participantes como aprobaciones.
  if (permit.signatures.some((item) => item.key === key)) return back();
  if (isApprovalKey && permit.status !== "submitted") return back();

  // Autorización de Field Service: el responsable del trabajo es quien elaboró el JSA, y nadie más.
  const isSelfApproval = is_jsa_self_approved(permit) && key === "executor";
  if (isSelfApproval && (actor.actorType !== "EMPLEADO" || actor.actorId !== permit.requestedByEmployeeNumber)) {
    return back("self_approval_owner");
  }

  // Un participante ligado a una persona solo lo firma ella (o un usuario de su proveedor, si es colaborador de un contratista).
  if (isParticipantKey && !(await can_sign_participant(actor, permit.id, Number(key.replace("participant_", ""))))) {
    return back("participant_not_you");
  }

  // En el JSA una misma persona puede participar y además firmar como responsable del trabajo o del área.
  // La autorización específica de cada rol se valida más adelante en sign_step.

  if (!image.startsWith(pngDataUrlPrefix) || image.length > maxSignatureLength) return back("signature");

  const attempt = await sign_step(actor, permit, key, image, offline);
  if (!attempt.ok) return back(attempt.errorCode);
  const now = new Date().toISOString();
  const signatures = [...permit.signatures, attempt.signature];
  const allApproved = requiredApprovals.every((item) =>
    signatures.some((signature) => signature.key === item.key),
  );
  const status = permit.status === "submitted" && allApproved ? "approved" : permit.status;

  const updated = await repositories.permits.save({
    ...permit,
    signatures,
    status,
    updatedAt: now,
    updatedBy: employeeNumber,
  });
  await repositories.audit.append_event({
    entityType: "permisos_trabajo",
    entityId: permit.id,
    action: "firmar",
    actorType: actor.actorType,
    actorId: employeeNumber,
    occurredAt: now,
    details: {
      event: "sign",
      key,
      status,
      ...(isSelfApproval ? { selfApprovalFise: true } : {}),
      ...(offline ? { origin: "offline", capturedAt: offline.capturedAt, capturedBy: offline.capturedBy } : {}),
    },
  });

  notify_permit_signed(permit, updated, key, employeeNumber);
  return { ok: true, permit: updated };
}
