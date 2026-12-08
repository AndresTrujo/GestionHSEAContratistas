"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { find_heights_signature, get_heights_verification_key, heightsApprovalSignatures, heightsMaxExtensionHours, heightsSlug, heightsVerificationCount, is_valid_today } from "@/config/trabajos_alturas";
import type { AuditAction } from "@/domain/auditoria";
import type { WorkPermit } from "@/domain/permisos";
import { get_session } from "@/lib/auth/sesion";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { notify_permit_signed } from "@/lib/notificaciones/avisos";
import { can_access_permit, can_sign_key, get_actor_type, require_permit_actor, type PermitActor } from "./actor";
import { can_sign_participant } from "./ejecutantes";
import { sign_step } from "./firma";
import { get_required_approvals, is_self_approved } from "@/config/tipos_permiso";
import { create_heights_record } from "./trabajos_alturas_servicio";

const basePath = `/permisos-trabajo/${heightsSlug}`;
const pngDataUrlPrefix = "data:image/png;base64,";
const maxSignatureLength = 300_000;

function read_text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

async function require_employee_number(): Promise<string> {
  const session = await get_session();
  if (!session || session.kind !== "EMPLEADO") redirect("/login");
  return session.employeeNumber;
}

async function append_audit(
  permitId: string,
  action: AuditAction,
  actor: string,
  details: Record<string, string | number | boolean | null>,
): Promise<void> {
  await get_repositories().audit.append_event({
    entityType: "permisos_trabajo",
    entityId: permitId,
    action,
    actorType: get_actor_type(actor),
    actorId: actor,
    occurredAt: new Date().toISOString(),
    details,
  });
}

async function load_open_permit(formData: FormData, actor: PermitActor, allowClosed = false): Promise<WorkPermit> {
  const permit = await get_repositories().permits.get_by_id(
    read_text(formData, "permitId"),
  );
  if (!permit || permit.fields.deletedAt || permit.permitTypeSlug !== heightsSlug || !can_access_permit(actor, permit)) redirect(basePath);
  if (permit.status === "closed" && !allowClosed) redirect(`${basePath}/${permit.id}`);
  return permit;
}

export async function create_heights_permit(formData: FormData): Promise<void> {
  const actor = await require_permit_actor();
  const result = await create_heights_record(formData, actor);
  if (!result.ok) redirect(`${basePath}/nuevo?error=${result.errorCode}`);
  redirect(`${basePath}/${result.permit.id}`);
}

/** Firma de autorización, verificación de HSEA o revalidación (extensión). */
export async function sign_heights_permit(formData: FormData): Promise<void> {
  const actor = await require_permit_actor();
  const employeeNumber = actor.actorId;
  const key = read_text(formData, "key");
  const allowClosed = /^executor_participant_\d+$/.test(key);
  const permit = await load_open_permit(formData, actor, allowClosed);
  const detailPath = `${basePath}/${permit.id}`;
  if (!can_sign_key(actor, key)) redirect(`${detailPath}?error=role`);

  const isApprovalKey = heightsApprovalSignatures.some((item) => item.key === key);
  const verificationPosition = Number(key.replace("verification_", ""));
  const isVerificationKey =
    key.startsWith("verification_") &&
    Number.isInteger(verificationPosition) &&
    verificationPosition >= 1 &&
    verificationPosition <= heightsVerificationCount;
  const isExtensionKey = key === "extension";
  const executorParticipantMatch = /^executor_participant_(\d+)$/.exec(key);
  const executorParticipantPosition = executorParticipantMatch ? Number(executorParticipantMatch[1]) : 0;
  const isExecutorParticipantKey = executorParticipantPosition > 0 &&
    Boolean(permit.fields[`executorAddedAt_${executorParticipantPosition}`]) &&
    Boolean(String(permit.fields[`executor${executorParticipantPosition}`] ?? "").trim()) &&
    !permit.fields[`executorRemovedAt_${executorParticipantPosition}`];
  if (!isApprovalKey && !isVerificationKey && !isExtensionKey && !isExecutorParticipantKey) redirect(detailPath);
  if (isExecutorParticipantKey && !(await can_sign_participant(actor, permit.id, executorParticipantPosition, "executor"))) {
    redirect(`${detailPath}?error=participant_not_you`);
  }
  if (find_heights_signature(permit, key)) redirect(detailPath);

  const image = read_text(formData, "signatureImage");
  if (!image.startsWith(pngDataUrlPrefix) || image.length > maxSignatureLength) {
    redirect(`${detailPath}?error=signature`);
  }

  const fields = { ...permit.fields };

  if (isApprovalKey) {
    if (permit.status !== "submitted") redirect(detailPath);
    // Segregación: una misma persona no puede firmar dos roles de autorización.
    const alreadySigned = heightsApprovalSignatures.some(
      (item) =>
        find_heights_signature(permit, item.key)?.employeeNumber === employeeNumber,
    );
    if (alreadySigned && actor.actorType === "EMPLEADO" && !actor.isAdmin && !is_self_approved(permit)) {
      redirect(`${detailPath}?error=same_person`);
    }

  } else if (isVerificationKey || isExtensionKey) {
    if (permit.status !== "approved") redirect(detailPath);
    if (!is_valid_today(permit)) redirect(`${detailPath}?error=expired`);

    if (isVerificationKey) {
      const previous = verificationPosition - 1;
      if (
        previous >= 1 &&
        !find_heights_signature(permit, get_heights_verification_key(previous))
      ) {
        redirect(`${detailPath}?error=order`);
      }
    } else {
      const hours = Number(read_text(formData, "extensionHours"));
      const from = read_text(formData, "extensionFrom");
      const to = read_text(formData, "extensionTo");
      if (
        !Number.isInteger(hours) ||
        hours < 1 ||
        hours > heightsMaxExtensionHours ||
        !from ||
        !to
      ) {
        redirect(`${detailPath}?error=extension`);
      }
      fields.extensionHours = hours;
      fields.extensionFrom = from;
      fields.extensionTo = to;
    }
  }

  const attempt = await sign_step(actor, permit, key, image);
  if (!attempt.ok) redirect(`${detailPath}?error=${attempt.errorCode}`);
  const now = new Date().toISOString();
  const signatures = [
    ...permit.signatures,
    attempt.signature,
  ];
  const allApproved = get_required_approvals(permit, heightsApprovalSignatures).every((item) =>
    signatures.some((signature) => signature.key === item.key),
  );
  const status = isApprovalKey && allApproved ? "approved" : permit.status;

  const updated = await get_repositories().permits.save({
    ...permit,
    fields,
    signatures,
    status,
    updatedAt: now,
    updatedBy: employeeNumber,
  });
  await append_audit(permit.id, "firmar", employeeNumber, {
    event: "sign",
    key,
    status,
  });

  notify_permit_signed(permit, updated, key, employeeNumber);
  revalidatePath(detailPath);
  redirect(detailPath);
}

export async function close_heights_permit(formData: FormData): Promise<void> {
  const employeeNumber = await require_employee_number();
  const permit = await load_open_permit(formData, {
    actorType: "EMPLEADO",
    actorId: employeeNumber,
    providerId: null,
    providerUserId: null,
  });
  const detailPath = `${basePath}/${permit.id}`;
  if (permit.status !== "approved") redirect(detailPath);

  const now = new Date().toISOString();
  await get_repositories().permits.save({
    ...permit,
    status: "closed",
    fields: { ...permit.fields, closedAt: now, closedBy: employeeNumber },
    updatedAt: now,
    updatedBy: employeeNumber,
  });
  await append_audit(permit.id, "actualizar", employeeNumber, { event: "close" });

  revalidatePath(detailPath);
  redirect(detailPath);
}
