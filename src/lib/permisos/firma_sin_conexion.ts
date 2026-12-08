import { confinedApprovalSignatures, confinedClosingSignature, confinedSlug, get_confined_executors, is_reading_out_of_limits } from "@/config/espacios_confinados";
import { get_required_approvals, is_permit_author, is_self_approved } from "@/config/tipos_permiso";
import { heightsApprovalSignatures, heightsMaxExtensionHours, heightsSlug, heightsVerificationCount } from "@/config/trabajos_alturas";
import { hotWorkApprovalSignatures, hotWorkSlug, hotWorkVerificationCount } from "@/config/trabajos_calientes";
import type { WorkPermit } from "@/domain/permisos";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { notify_permit_signed } from "@/lib/notificaciones/avisos";
import { can_access_permit, can_sign_key, type PermitActor } from "./actor";
import { can_sign_participant } from "./ejecutantes";
import { sign_step, type OfflineSignatureInfo } from "./firma";
import { is_valid_at } from "./operaciones_sin_conexion";

const pngDataUrlPrefix = "data:image/png;base64,";
const maxSignatureLength = 300_000;

/** Firmas de autorización por permiso; hoy sin conexión solo se capturan estas y las de ejecutantes. */
const approvalsBySlug: Record<string, readonly { key: string }[]> = {
  "trabajos-en-alturas": heightsApprovalSignatures,
  "trabajos-calientes": hotWorkApprovalSignatures,
  "espacios-confinados": confinedApprovalSignatures,
};

export function is_offline_signable_slug(slug: string): boolean {
  return slug in approvalsBySlug;
}

export type SignOfflineResult = { ok: true; permit: WorkPermit } | { ok: false; errorCode: string };

/**
 * Firma de autorización o de ejecutante de un permiso de alturas, trabajos calientes o espacios confinados que
 * llegó de un dispositivo. Aplica las mismas reglas que la pantalla en línea (rol, autor, orden, una firma por
 * apartado); las verificaciones, las lecturas y el cierre se siguen haciendo en línea.
 */
export async function sign_permit_offline(
  permitId: string,
  key: string,
  image: string,
  actor: PermitActor,
  offline: OfflineSignatureInfo,
  extension?: { hours: number; from: string; to: string },
): Promise<SignOfflineResult> {
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(permitId);
  const approvals = permit ? approvalsBySlug[permit.permitTypeSlug] : undefined;
  if (!permit || !approvals || permit.fields.deletedAt || !can_access_permit(actor, permit)) return { ok: false, errorCode: "not_found" };
  if (!can_sign_key(actor, key)) return { ok: false, errorCode: "role" };

  const isApprovalKey = approvals.some((item) => item.key === key);
  const match = /^executor_participant_(\d+)$/.exec(key);
  const position = match ? Number(match[1]) : 0;
  // D4: en un permiso autoautorizado, su autor recaba en su dispositivo la firma de cada ejecutante; en los demás,
  // el ejecutante debe estar ya dado de alta como participante.
  const authorCollects = is_self_approved(permit) && actor.actorType === "EMPLEADO" && is_permit_author(permit, actor.actorId);
  const isExecutorKey =
    position > 0 &&
    (authorCollects || Boolean(permit.fields[`executorAddedAt_${position}`])) &&
    Boolean(String(permit.fields[`executor${position}`] ?? "").trim()) &&
    !permit.fields[`executorRemovedAt_${position}`];
  const verificationCount = permit.permitTypeSlug === heightsSlug ? heightsVerificationCount : permit.permitTypeSlug === hotWorkSlug ? hotWorkVerificationCount : 0;
  const verificationPosition = key.startsWith("verification_") ? Number(key.slice("verification_".length)) : 0;
  const isVerificationKey = verificationPosition >= 1 && verificationPosition <= verificationCount && Number.isInteger(verificationPosition);
  const isClosingKey = permit.permitTypeSlug === confinedSlug && key === confinedClosingSignature.key;
  const isExtensionKey = permit.permitTypeSlug === heightsSlug && key === "extension";
  if (!isApprovalKey && !isExecutorKey && !isVerificationKey && !isClosingKey && !isExtensionKey) return { ok: false, errorCode: "key_unsupported" };
  if (isExecutorKey && !(await can_sign_participant(actor, permit.id, position, "executor"))) return { ok: false, errorCode: "participant_not_you" };
  if (permit.signatures.some((item) => item.key === key)) return { ok: false, errorCode: "already_signed" };
  if (permit.status === "closed" && !isExecutorKey) return { ok: false, errorCode: "closed" };
  if (!image.startsWith(pngDataUrlPrefix) || image.length > maxSignatureLength) return { ok: false, errorCode: "signature" };

  if (isApprovalKey) {
    if (permit.status !== "submitted") return { ok: false, errorCode: "status" };
    if (permit.permitTypeSlug === "espacios-confinados" && is_reading_out_of_limits(permit, 1)) return { ok: false, errorCode: "initial_limits" };
  }

  if (isVerificationKey) {
    if (permit.status !== "approved") return { ok: false, errorCode: "status" };
    if (!is_valid_at(permit, offline.capturedAt)) return { ok: false, errorCode: "expired" };
    if (verificationPosition > 1 && !permit.signatures.some((item) => item.key === `verification_${verificationPosition - 1}`)) {
      return { ok: false, errorCode: "order" };
    }
  }
  const extensionFields: Record<string, string | number> = {};
  if (isExtensionKey) {
    if (permit.status !== "approved") return { ok: false, errorCode: "status" };
    if (!is_valid_at(permit, offline.capturedAt)) return { ok: false, errorCode: "expired" };
    if (
      !extension ||
      !Number.isInteger(extension.hours) ||
      extension.hours < 1 ||
      extension.hours > heightsMaxExtensionHours ||
      !extension.from ||
      !extension.to
    ) {
      return { ok: false, errorCode: "extension" };
    }
    extensionFields.extensionHours = extension.hours;
    extensionFields.extensionFrom = extension.from;
    extensionFields.extensionTo = extension.to;
  }
  if (isClosingKey) {
    if (permit.status !== "approved") return { ok: false, errorCode: "status" };
    // HSEA verifica las condiciones finales: nadie debe seguir dentro.
    const inside = get_confined_executors(permit).some((_, index) => permit.fields[`entry${index + 1}At`] && !permit.fields[`exit${index + 1}At`]);
    if (inside) return { ok: false, errorCode: "inside" };
  }

  const attempt = await sign_step(actor, permit, key, image, offline);
  if (!attempt.ok) return { ok: false, errorCode: attempt.errorCode };

  const now = new Date().toISOString();
  const signatures = [...permit.signatures, attempt.signature];
  const allApproved = get_required_approvals(permit, approvals).every((item) => signatures.some((signature) => signature.key === item.key));
  const status = isClosingKey ? "closed" : isApprovalKey && allApproved ? "approved" : permit.status;
  const updated = await repositories.permits.save({ ...permit, fields: { ...permit.fields, ...extensionFields }, signatures, status, updatedAt: now, updatedBy: actor.actorId });
  await repositories.audit.append_event({
    entityType: "permisos_trabajo",
    entityId: permit.id,
    action: "firmar",
    actorType: actor.actorType,
    actorId: actor.actorId,
    occurredAt: now,
    details: { event: "sign", key, status, origin: "offline", capturedAt: offline.capturedAt, capturedBy: offline.capturedBy },
  });
  notify_permit_signed(permit, updated, key, actor.actorId);
  return { ok: true, permit: updated };
}
