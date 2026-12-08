import { confinedApprovalSignatures, is_reading_out_of_limits } from "@/config/espacios_confinados";
import { get_required_approvals } from "@/config/tipos_permiso";
import { heightsApprovalSignatures } from "@/config/trabajos_alturas";
import { hotWorkApprovalSignatures } from "@/config/trabajos_calientes";
import type { WorkPermit } from "@/domain/permisos";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { notify_permit_signed } from "@/lib/notificaciones/avisos";
import { can_access_permit, can_sign_key, type PermitActor } from "./actor";
import { can_sign_participant } from "./ejecutantes";
import { sign_step, type OfflineSignatureInfo } from "./firma";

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
): Promise<SignOfflineResult> {
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(permitId);
  const approvals = permit ? approvalsBySlug[permit.permitTypeSlug] : undefined;
  if (!permit || !approvals || permit.fields.deletedAt || !can_access_permit(actor, permit)) return { ok: false, errorCode: "not_found" };
  if (!can_sign_key(actor, key)) return { ok: false, errorCode: "role" };

  const isApprovalKey = approvals.some((item) => item.key === key);
  const match = /^executor_participant_(\d+)$/.exec(key);
  const position = match ? Number(match[1]) : 0;
  const isExecutorKey =
    position > 0 &&
    Boolean(permit.fields[`executorAddedAt_${position}`]) &&
    Boolean(String(permit.fields[`executor${position}`] ?? "").trim()) &&
    !permit.fields[`executorRemovedAt_${position}`];
  if (!isApprovalKey && !isExecutorKey) return { ok: false, errorCode: "key_unsupported" };
  if (isExecutorKey && !(await can_sign_participant(actor, permit.id, position, "executor"))) return { ok: false, errorCode: "participant_not_you" };
  if (permit.signatures.some((item) => item.key === key)) return { ok: false, errorCode: "already_signed" };
  if (permit.status === "closed" && !isExecutorKey) return { ok: false, errorCode: "closed" };
  if (!image.startsWith(pngDataUrlPrefix) || image.length > maxSignatureLength) return { ok: false, errorCode: "signature" };

  if (isApprovalKey) {
    if (permit.status !== "submitted") return { ok: false, errorCode: "status" };
    if (permit.permitTypeSlug === "espacios-confinados" && is_reading_out_of_limits(permit, 1)) return { ok: false, errorCode: "initial_limits" };
  }

  const attempt = await sign_step(actor, permit, key, image, offline);
  if (!attempt.ok) return { ok: false, errorCode: attempt.errorCode };

  const now = new Date().toISOString();
  const signatures = [...permit.signatures, attempt.signature];
  const allApproved = get_required_approvals(permit, approvals).every((item) => signatures.some((signature) => signature.key === item.key));
  const status = isApprovalKey && allApproved ? "approved" : permit.status;
  const updated = await repositories.permits.save({ ...permit, signatures, status, updatedAt: now, updatedBy: actor.actorId });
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
