import {
  confinedApprovalSignatures,
  confinedGases,
  confinedReadingCount,
  confinedSlug,
  confinedValidityHours,
  get_confined_executors,
  get_reading_count,
  get_reading_field,
  is_out_of_limits,
  is_reading_out_of_limits,
} from "@/config/espacios_confinados";
import { get_required_approvals } from "@/config/tipos_permiso";
import { heightsSlug } from "@/config/trabajos_alturas";
import { get_hot_work_approval_signatures, hotWorkSlug, hotWorkValidityHours } from "@/config/trabajos_calientes";
import type { WorkPermit } from "@/domain/permisos";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_date_mx } from "@/lib/data/identidad";
import type { PermitActor } from "./actor";
import { can_access_permit } from "./actor";

/**
 * Operación de un permiso capturada sin conexión (lecturas, movimientos, cierre, inspección posterior). Se aplica
 * con las mismas reglas que la pantalla en línea, pero la vigencia se evalúa a la hora de captura del evento y la
 * marca de tiempo guardada es la del dispositivo (la hora oficial de sincronización queda en la auditoría).
 */
export type OperationEvent =
  | { type: "reading"; values: Record<string, number>; capturedAt: string }
  | { type: "movement"; position: number; kind: "entry" | "exit"; capturedAt: string }
  | { type: "close"; capturedAt: string }
  | { type: "post_inspection"; result: "yes" | "no"; capturedAt: string };

export type OperationResult = { ok: true; permit: WorkPermit } | { ok: false; errorCode: string };

/** Hora de la firma: la del dispositivo si se recabó sin conexión. */
function signed_instant(signature: { signedAt: string; capturedAt?: string }): string {
  return signature.capturedAt ?? signature.signedAt;
}

/** Vigencia a la hora del evento: desde la última firma de autorización (hora de captura) por N horas. */
export function is_valid_at(permit: WorkPermit, instant: string): boolean {
  const at = new Date(instant).getTime();
  if (permit.permitTypeSlug === heightsSlug) {
    if (permit.fields.date === get_date_mx(new Date(instant))) return true;
    // Registro atrasado sin conexión (capturado después del día del trabajo): sus firmas se recaban después.
    return permit.offline !== undefined && String(permit.fields.date) < get_date_mx(new Date(permit.offline.capturedAt));
  }
  const approvals: readonly { key: string }[] =
    permit.permitTypeSlug === hotWorkSlug ? get_hot_work_approval_signatures(permit) : permit.permitTypeSlug === confinedSlug ? confinedApprovalSignatures : [];
  const hours = permit.permitTypeSlug === hotWorkSlug ? hotWorkValidityHours : confinedValidityHours;
  if (approvals.length === 0) return true;
  const required = get_required_approvals(permit, approvals);
  const times = required.map((item) => permit.signatures.find((signature) => signature.key === item.key)).map((signature) => (signature ? signed_instant(signature) : null));
  if (times.some((time) => time === null)) return true;
  const last = (times as string[]).sort().at(-1);
  if (!last) return true;
  return at <= new Date(last).getTime() + hours * 60 * 60 * 1000;
}

export async function apply_operation_event(
  permitId: string,
  event: OperationEvent,
  actor: PermitActor,
  offline: { capturedBy: string },
): Promise<OperationResult> {
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(permitId);
  if (!permit || permit.fields.deletedAt || !can_access_permit(actor, permit)) return { ok: false, errorCode: "not_found" };
  if (actor.actorType !== "EMPLEADO") return { ok: false, errorCode: "role" };

  const capturedAt = new Date(event.capturedAt).toISOString();
  const fields = { ...permit.fields };
  let status = permit.status;
  let auditEvent: string;
  let details: Record<string, string | number | boolean | null> = {};

  if (event.type === "reading") {
    if (permit.permitTypeSlug !== confinedSlug) return { ok: false, errorCode: "event_unsupported" };
    if (permit.status !== "approved") return { ok: false, errorCode: "status" };
    if (!is_valid_at(permit, capturedAt)) return { ok: false, errorCode: "expired" };
    const position = get_reading_count(permit) + 1;
    if (position > confinedReadingCount) return { ok: false, errorCode: "readings_full" };
    for (const gas of confinedGases) {
      const value = event.values[gas.key];
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return { ok: false, errorCode: "reading" };
      fields[get_reading_field(position, gas.key)] = value;
    }
    fields[`reading${position}At`] = capturedAt;
    fields[`reading${position}By`] = actor.actorId;
    auditEvent = "reading";
    details = {
      reading: position,
      outOfLimits: confinedGases.some((gas) => is_out_of_limits(gas.key, Number(fields[get_reading_field(position, gas.key)]))),
    };
  } else if (event.type === "movement") {
    if (permit.permitTypeSlug !== confinedSlug) return { ok: false, errorCode: "event_unsupported" };
    const executors = get_confined_executors(permit);
    const { position, kind } = event;
    if (permit.status !== "approved" || !Number.isInteger(position) || position < 1 || position > executors.length) return { ok: false, errorCode: "status" };
    if (kind !== "entry" && kind !== "exit") return { ok: false, errorCode: "event_unsupported" };
    if (permit.fields[`executorRemovedAt_${position}`] && kind !== "exit") return { ok: false, errorCode: "status" };
    const entryField = `entry${position}At`;
    const exitField = `exit${position}At`;
    if (kind === "entry") {
      if (permit.fields[entryField]) return { ok: false, errorCode: "status" };
      if (permit.fields[`medical${position}`] !== "fit") return { ok: false, errorCode: "unfit" };
      if (!is_valid_at(permit, capturedAt)) return { ok: false, errorCode: "expired" };
      if (is_reading_out_of_limits(permit, get_reading_count(permit))) return { ok: false, errorCode: "atmosphere" };
    } else if (!permit.fields[entryField] || permit.fields[exitField]) {
      return { ok: false, errorCode: "status" };
    }
    fields[kind === "entry" ? entryField : exitField] = capturedAt;
    fields[`${kind}${position}By`] = actor.actorId;
    auditEvent = kind;
    details = { executor: position };
  } else if (event.type === "close") {
    if (permit.permitTypeSlug !== heightsSlug) return { ok: false, errorCode: "event_unsupported" };
    if (permit.status !== "approved") return { ok: false, errorCode: "status" };
    status = "closed";
    fields.closedAt = capturedAt;
    fields.closedBy = actor.actorId;
    auditEvent = "close";
  } else {
    if (permit.permitTypeSlug !== hotWorkSlug) return { ok: false, errorCode: "event_unsupported" };
    if (permit.status !== "approved" || (event.result !== "yes" && event.result !== "no")) return { ok: false, errorCode: "status" };
    const done = event.result === "yes";
    status = done ? "closed" : permit.status;
    fields.postInspectionDone = done;
    fields.postInspectionAt = capturedAt;
    fields.postInspectionBy = actor.actorId;
    auditEvent = "post_inspection";
    details = { done };
  }

  const now = new Date().toISOString();
  const updated = await repositories.permits.save({ ...permit, status, fields, updatedAt: now, updatedBy: actor.actorId });
  await repositories.audit.append_event({
    entityType: "permisos_trabajo",
    entityId: permit.id,
    action: "actualizar",
    actorType: actor.actorType,
    actorId: actor.actorId,
    occurredAt: now,
    details: { event: auditEvent, ...details, origin: "offline", capturedAt, capturedBy: offline.capturedBy },
  });
  return { ok: true, permit: updated };
}
