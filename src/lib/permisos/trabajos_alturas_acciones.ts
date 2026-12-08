"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  heightsAnswerLabels,
  heightsPpeOptions,
  find_heights_signature,
  get_heights_checklist_field,
  get_heights_verification_key,
  heightsApprovalSignatures,
  heightsChecklistItems,
  heightsMaxExecutors,
  heightsMaxExtensionHours,
  heightsSlug,
  heightsVerificationCount,
  is_valid_today,
} from "@/config/trabajos_alturas";
import type { AuditAction } from "@/domain/auditoria";
import type { WorkPermit } from "@/domain/permisos";
import { get_session } from "@/lib/auth/sesion";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { notify_permit_created, notify_permit_signed } from "@/lib/notificaciones/avisos";
import {
  can_access_permit,
  can_sign_key,
  get_actor_type,
  require_permit_actor,
  type PermitActor,
} from "./actor";
import { apply_self_approval } from "./autoaprobacion";
import { read_permit_area } from "./area";
import { can_sign_participant, read_executors, register_executor_participants } from "./ejecutantes";
import { sign_step } from "./firma";
import { get_required_approvals, is_self_approved } from "@/config/tipos_permiso";
import { resolve_requester_unit } from "./unidad_solicitante";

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
  const employeeNumber = actor.actorId;
  const repositories = get_repositories();

  const fields: WorkPermit["fields"] = {
    // Lo elegido en el selector si es una opción permitida; si no, el de su perfil.
    department: await resolve_requester_unit(formData, "department"),
    date: read_text(formData, "date"),
    workArea: read_text(formData, "workArea"),
    description: read_text(formData, "description"),
    startTime: read_text(formData, "startTime"),
    endTime: read_text(formData, "endTime"),
  };
  const requiredFields = Object.keys(fields);
  const hasMissingField = requiredFields.some((name) => !fields[name]);

  const executors = await read_executors(formData, actor, heightsSlug, heightsMaxExecutors);
  if (!executors.ok) redirect(`${basePath}/nuevo?error=${executors.errorCode}`);
  executors.names.forEach((name, index) => {
    fields[`executor${index + 1}`] = name;
  });
  const executorCount = executors.names.filter(Boolean).length;
  const submittedExecutorCount = Number(read_text(formData, "executorCount"));
  fields.executorCount = Number.isInteger(submittedExecutorCount) && submittedExecutorCount >= 6
    ? Math.min(submittedExecutorCount, 100)
    : 6;

  const validAnswers: string[] = Object.keys(heightsAnswerLabels);
  let isChecklistComplete = true;
  for (const item of heightsChecklistItems) {
    const fieldName = get_heights_checklist_field(item.id);
    const answer = read_text(formData, fieldName);
    if (!validAnswers.includes(answer)) isChecklistComplete = false;
    fields[fieldName] = answer;
  }

  // Equipo de protección personal requerido (pregunta 2).
  const validPpe: string[] = heightsPpeOptions.map((option) => option.slug);
  fields.ppe = formData
    .getAll("ppe")
    .filter((value): value is string => typeof value === "string")
    .filter((value) => validPpe.includes(value))
    .join(",");
  fields.ppeOther = read_text(formData, "ppeOther");

  if (hasMissingField || executorCount === 0 || !isChecklistComplete) {
    redirect(`${basePath}/nuevo?error=incomplete`);
  }

  const selectedArea = await read_permit_area(formData);
  if (!selectedArea) redirect(`${basePath}/nuevo?error=incomplete`);
  const existing = await repositories.permits.list_by_type(heightsSlug);
  const year = new Date().getFullYear();
  fields.folio = `TA-${year}-${String(existing.length + 1).padStart(4, "0")}`;
  const selfApproval = apply_self_approval(heightsSlug, fields, actor);

  const now = new Date().toISOString();
  const permit = await repositories.permits.save({
    id: crypto.randomUUID(),
    permitTypeSlug: heightsSlug,
    status: "submitted",
    requestedByEmployeeNumber: actor.actorType === "EMPLEADO" ? employeeNumber : "",
    requestedByProviderUserId: actor.providerUserId,
    providerId: executors.providerId,
    area: selectedArea.area,
    signatures: [
      { key: "requester", employeeNumber, signedAt: now, image: null },
    ],
    fields,
    createdAt: now,
    createdBy: employeeNumber,
    updatedAt: now,
    updatedBy: employeeNumber,
  });

  await register_executor_participants(permit.id, executors, actor);
  await append_audit(permit.id, "crear", employeeNumber, {
    folio: String(fields.folio),
    selfApprovalFise: selfApproval,
  });
  notify_permit_created(permit, employeeNumber);
  redirect(`${basePath}/${permit.id}`);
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
