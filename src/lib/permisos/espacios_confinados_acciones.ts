"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { confinedApprovalSignatures, confinedClosingSignature, confinedGases, confinedReadingCount, confinedSlug, find_confined_signature, get_confined_executors, get_confined_valid_until, get_reading_count, get_reading_field, is_out_of_limits, is_reading_out_of_limits } from "@/config/espacios_confinados";
import type { AuditAction } from "@/domain/auditoria";
import type { WorkPermit } from "@/domain/permisos";
import { get_session } from "@/lib/auth/sesion";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { notify_permit_signed } from "@/lib/notificaciones/avisos";
import { can_access_permit, can_sign_key, employee_actor, get_actor_type, require_permit_actor, type PermitActor } from "./actor";
import { can_sign_participant } from "./ejecutantes";
import { sign_step } from "./firma";
import { get_required_approvals, is_self_approved } from "@/config/tipos_permiso";
import { create_confined_record } from "./espacios_confinados_servicio";

const basePath = `/permisos-trabajo/${confinedSlug}`;
const pngDataUrlPrefix = "data:image/png;base64,";
const maxSignatureLength = 300_000;

function read_text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Lee un número finito y no negativo; devuelve null si no es válido. */
function read_number(formData: FormData, name: string): number | null {
  const text = read_text(formData, name);
  if (!text) return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : null;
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
  if (!permit || permit.fields.deletedAt || permit.permitTypeSlug !== confinedSlug || !can_access_permit(actor, permit)) redirect(basePath);
  if (permit.status === "closed" && !allowClosed) redirect(`${basePath}/${permit.id}`);
  return permit;
}

function is_expired(permit: WorkPermit): boolean {
  const validUntil = get_confined_valid_until(permit);
  return validUntil !== null && validUntil.getTime() < Date.now();
}

export async function create_confined_permit(formData: FormData): Promise<void> {
  const actor = await require_permit_actor();
  const result = await create_confined_record(formData, actor);
  if (!result.ok) redirect(`${basePath}/nuevo?error=${result.errorCode}`);
  redirect(`${basePath}/${result.permit.id}`);
}

/** Firma de autorización o firma final de HSEA al concluir el trabajo. */
export async function sign_confined_permit(formData: FormData): Promise<void> {
  const actor = await require_permit_actor();
  const employeeNumber = actor.actorId;
  const key = read_text(formData, "key");
  const allowClosed = /^executor_participant_\d+$/.test(key);
  const permit = await load_open_permit(formData, actor, allowClosed);
  const detailPath = `${basePath}/${permit.id}`;
  if (!can_sign_key(actor, key)) redirect(`${detailPath}?error=role`);

  const isApprovalKey = confinedApprovalSignatures.some((item) => item.key === key);
  const isClosingKey = key === confinedClosingSignature.key;
  const executorParticipantMatch = /^executor_participant_(\d+)$/.exec(key);
  const executorParticipantPosition = executorParticipantMatch ? Number(executorParticipantMatch[1]) : 0;
  const isExecutorParticipantKey = executorParticipantPosition > 0 &&
    Boolean(permit.fields[`executorAddedAt_${executorParticipantPosition}`]) &&
    Boolean(String(permit.fields[`executor${executorParticipantPosition}`] ?? "").trim()) &&
    !permit.fields[`executorRemovedAt_${executorParticipantPosition}`];
  if (!isApprovalKey && !isClosingKey && !isExecutorParticipantKey) redirect(detailPath);
  if (isExecutorParticipantKey && !(await can_sign_participant(actor, permit.id, executorParticipantPosition, "executor"))) {
    redirect(`${detailPath}?error=participant_not_you`);
  }
  if (find_confined_signature(permit, key)) redirect(detailPath);

  // Segregación: una misma persona no puede firmar dos roles del permiso.
  if (!isExecutorParticipantKey && actor.actorType === "EMPLEADO" && !actor.isAdmin && !is_self_approved(permit) && permit.signatures.some((item) => item.employeeNumber === employeeNumber)) {
    redirect(`${detailPath}?error=same_person`);
  }

  const image = read_text(formData, "signatureImage");
  if (!image.startsWith(pngDataUrlPrefix) || image.length > maxSignatureLength) {
    redirect(`${detailPath}?error=signature`);
  }

  const fields = { ...permit.fields };

  if (isApprovalKey) {
    if (permit.status !== "submitted") redirect(detailPath);
    if (is_reading_out_of_limits(permit, 1)) redirect(`${detailPath}?error=initial_limits`);

  } else if (isClosingKey) {
    // HSEA verifica las condiciones finales: nadie debe seguir dentro.
    if (permit.status !== "approved") redirect(detailPath);
    const executors = get_confined_executors(permit);
    const someoneInside = executors.some(
      (_, index) =>
        permit.fields[`entry${index + 1}At`] && !permit.fields[`exit${index + 1}At`],
    );
    if (someoneInside) redirect(`${detailPath}?error=inside`);
  }

  const attempt = await sign_step(actor, permit, key, image);
  if (!attempt.ok) redirect(`${detailPath}?error=${attempt.errorCode}`);
  const now = new Date().toISOString();
  const signatures = [
    ...permit.signatures,
    attempt.signature,
  ];
  const allApproved = get_required_approvals(permit, confinedApprovalSignatures).every((item) =>
    signatures.some((signature) => signature.key === item.key),
  );
  const status = isClosingKey ? "closed" : isApprovalKey && allApproved ? "approved" : permit.status;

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

/** Registra la hora de entrada o salida de un ejecutante. */
export async function record_confined_movement(formData: FormData): Promise<void> {
  const employeeNumber = await require_employee_number();
  const permit = await load_open_permit(formData, employee_actor(employeeNumber));
  const detailPath = `${basePath}/${permit.id}`;
  const position = Number(read_text(formData, "position"));
  const kind = read_text(formData, "kind");
  const executors = get_confined_executors(permit);

  if (
    permit.status !== "approved" ||
    !Number.isInteger(position) ||
    position < 1 ||
    position > executors.length ||
    (permit.fields[`executorRemovedAt_${position}`] && kind !== "exit") ||
    (kind !== "entry" && kind !== "exit")
  ) {
    redirect(detailPath);
  }

  const entryField = `entry${position}At`;
  const exitField = `exit${position}At`;
  const fields = { ...permit.fields };

  if (kind === "entry") {
    if (permit.fields[entryField]) redirect(detailPath);
    if (permit.fields[`medical${position}`] !== "fit") redirect(`${detailPath}?error=unfit`);
    if (is_expired(permit)) redirect(`${detailPath}?error=expired`);
    // No se permite entrar si la última lectura está fuera de límites.
    if (is_reading_out_of_limits(permit, get_reading_count(permit))) {
      redirect(`${detailPath}?error=atmosphere`);
    }
  } else if (!permit.fields[entryField] || permit.fields[exitField]) {
    redirect(detailPath);
  }

  const now = new Date().toISOString();
  fields[kind === "entry" ? entryField : exitField] = now;
  fields[`${kind}${position}By`] = employeeNumber;

  await get_repositories().permits.save({
    ...permit,
    fields,
    updatedAt: now,
    updatedBy: employeeNumber,
  });
  await append_audit(permit.id, "actualizar", employeeNumber, {
    event: kind === "entry" ? "entry" : "exit",
    executor: position,
  });

  revalidatePath(detailPath);
  redirect(detailPath);
}

/** Registra una lectura de atmósfera posterior a la inicial (hasta 5 en total). */
export async function record_confined_reading(formData: FormData): Promise<void> {
  const employeeNumber = await require_employee_number();
  const permit = await load_open_permit(formData, employee_actor(employeeNumber));
  const detailPath = `${basePath}/${permit.id}`;
  if (permit.status !== "approved") redirect(detailPath);
  if (is_expired(permit)) redirect(`${detailPath}?error=expired`);

  const position = get_reading_count(permit) + 1;
  if (position > confinedReadingCount) redirect(`${detailPath}?error=readings_full`);

  const now = new Date().toISOString();
  const fields = { ...permit.fields };
  for (const gas of confinedGases) {
    const value = read_number(formData, gas.key);
    if (value === null) redirect(`${detailPath}?error=reading`);
    fields[get_reading_field(position, gas.key)] = value;
  }
  fields[`reading${position}At`] = now;
  fields[`reading${position}By`] = employeeNumber;

  const saved = await get_repositories().permits.save({
    ...permit,
    fields,
    updatedAt: now,
    updatedBy: employeeNumber,
  });
  const outOfLimits = confinedGases.some((gas) =>
    is_out_of_limits(gas.key, Number(fields[get_reading_field(position, gas.key)])),
  );
  await append_audit(saved.id, "actualizar", employeeNumber, {
    event: "reading",
    reading: position,
    outOfLimits,
  });

  revalidatePath(detailPath);
  redirect(detailPath);
}
