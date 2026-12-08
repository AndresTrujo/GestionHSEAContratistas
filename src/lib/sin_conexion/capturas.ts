import { jsaSlug } from "@/config/jsa";
import { fieldServiceRoleCode } from "@/config/permisos";
import type { EmployeeSession } from "@/lib/auth/sesion";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_actor_from_session } from "@/lib/permisos/actor";
import { create_jsa_record, sign_jsa_record } from "@/lib/permisos/jsa_servicio";
import { apply_operation_event, type OperationEvent } from "@/lib/permisos/operaciones_sin_conexion";
import { sign_permit_offline } from "@/lib/permisos/firma_sin_conexion";
import { create_heights_record } from "@/lib/permisos/trabajos_alturas_servicio";
import { create_hot_work_record } from "@/lib/permisos/trabajos_calientes_servicio";
import { create_confined_record } from "@/lib/permisos/espacios_confinados_servicio";
import { confinedSlug } from "@/config/espacios_confinados";
import { heightsSlug } from "@/config/trabajos_alturas";
import { hotWorkSlug } from "@/config/trabajos_calientes";
import type { OfflineCreateOptions } from "@/lib/permisos/captura_sin_conexion";
import type { PermitActor } from "@/lib/permisos/actor";
import type { WorkPermit } from "@/domain/permisos";
import { check_offline_grant } from "./autorizacion";
import { compute_content_hash, entries_to_form_data, is_entries } from "./entradas";
import { offlineSchemaVersion, type CaptureEventOutcome, type CapturePayload, type CaptureEvent, type CaptureResponse } from "./tipos";

/** Diferencia máxima razonable entre el reloj del dispositivo y el del servidor; más allá solo se marca en la auditoría. */
export const maxClockSkewMs = 24 * 60 * 60 * 1000;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Permisos que se pueden capturar sin conexión (Field Service). */
export const supportedSlugs: string[] = [jsaSlug, heightsSlug, hotWorkSlug, confinedSlug];

type CreateOutcome = { ok: true; permit: WorkPermit } | { ok: false; errorCode: string };

function create_permit_record(slug: string, formData: FormData, actor: PermitActor, offline: OfflineCreateOptions): Promise<CreateOutcome> {
  if (slug === heightsSlug) return create_heights_record(formData, actor, offline);
  if (slug === hotWorkSlug) return create_hot_work_record(formData, actor, offline);
  if (slug === confinedSlug) return create_confined_record(formData, actor, offline);
  return create_jsa_record(formData, actor, offline);
}

export type ParsedCapture = { ok: true; payload: CapturePayload } | { ok: false; errorCode: string };

/** Valida la forma del cuerpo recibido (el contenido del JSA se valida después, con las reglas del formulario). */
export function parse_capture_payload(body: unknown): ParsedCapture {
  if (typeof body !== "object" || body === null) return { ok: false, errorCode: "invalid_payload" };
  const value = body as Record<string, unknown>;
  const { clientId, permitTypeSlug, deviceId, capturedAt, provisionalFolio, dataVersion, entries, events, offlineGrant, schemaVersion } = value;
  if (schemaVersion !== offlineSchemaVersion) return { ok: false, errorCode: "schema_unsupported" };
  if (typeof clientId !== "string" || !uuidPattern.test(clientId)) return { ok: false, errorCode: "invalid_payload" };
  if (typeof deviceId !== "string" || !uuidPattern.test(deviceId)) return { ok: false, errorCode: "invalid_payload" };
  if (typeof capturedAt !== "string" || Number.isNaN(new Date(capturedAt).getTime())) return { ok: false, errorCode: "invalid_payload" };
  if (typeof provisionalFolio !== "string" || provisionalFolio.length > 40) return { ok: false, errorCode: "invalid_payload" };
  if (typeof dataVersion !== "string" || dataVersion.length > 80) return { ok: false, errorCode: "invalid_payload" };
  if (typeof offlineGrant !== "string" || offlineGrant.length > 2000) return { ok: false, errorCode: "invalid_payload" };
  if (!is_entries(entries) || entries.length > 5000) return { ok: false, errorCode: "invalid_payload" };
  if (!Array.isArray(events)) return { ok: false, errorCode: "invalid_payload" };
  if (typeof permitTypeSlug !== "string" || !supportedSlugs.includes(permitTypeSlug)) return { ok: false, errorCode: "permit_type_unsupported" };
  return {
    ok: true,
    payload: {
      schemaVersion: offlineSchemaVersion,
      clientId,
      permitTypeSlug,
      deviceId,
      capturedAt: new Date(capturedAt).toISOString(),
      provisionalFolio,
      dataVersion,
      entries,
      events: events as CapturePayload["events"],
      offlineGrant,
    },
  };
}

/**
 * Procesa una captura sin conexión. Idempotente por `clientId`: reenviar una captura ya sincronizada devuelve el
 * mismo resultado sin crear otro permiso. Nunca confía en el dispositivo: la sesión, el grant del dispositivo, el
 * rol vigente y las reglas del formulario (certificaciones a la fecha de captura) se validan aquí.
 */
export async function process_capture(session: EmployeeSession, payload: CapturePayload, now: Date = new Date()): Promise<CaptureResponse> {
  const { permits, offlineDevices } = get_repositories();

  const previous = await permits.find_by_client_id(payload.clientId);
  if (previous) {
    // Una captura solo la repite su autor: nadie más puede ver el folio de otra.
    if (previous.requestedByEmployeeNumber !== session.employeeNumber) return { status: "rejected", errorCode: "not_allowed" };
    return build_response(previous, await apply_events(previous, session, payload));
  }

  const device = await offlineDevices.get(payload.deviceId);
  const grant = check_offline_grant({
    grant: payload.offlineGrant,
    sessionEmployeeNumber: session.employeeNumber,
    capturedAt: payload.capturedAt,
    device,
  });
  if (!grant.ok) return { status: "rejected", errorCode: grant.errorCode };
  if (grant.deviceId !== payload.deviceId) return { status: "rejected", errorCode: "grant_invalid" };

  // El rol de Field Service debe seguir vigente: la autoautorización solo es válida para quien lo tiene.
  if (!session.roleCodes.includes(fieldServiceRoleCode)) return { status: "rejected", errorCode: "not_allowed" };

  const clockSkew = Math.abs(now.getTime() - new Date(payload.capturedAt).getTime()) > maxClockSkewMs;
  // Una captura "del futuro" (reloj adelantado) no es creíble: se rechaza para que se corrija el reloj.
  if (new Date(payload.capturedAt).getTime() > now.getTime() + maxClockSkewMs) return { status: "rejected", errorCode: "clock_invalid" };

  const created = await create_permit_record(payload.permitTypeSlug, entries_to_form_data(payload.entries), get_actor_from_session(session), {
    clientId: payload.clientId,
    deviceId: payload.deviceId,
    capturedAt: payload.capturedAt,
    provisionalFolio: payload.provisionalFolio,
    dataVersion: payload.dataVersion,
    clockSkew,
  });
  if (!created.ok) return { status: "rejected", errorCode: created.errorCode };

  return build_response(created.permit, await apply_events(created.permit, session, payload));
}

function build_response(permit: WorkPermit, events: CaptureEventOutcome[]): CaptureResponse {
  return {
    status: events.some((event) => event.result === "rechazado") ? "synced_with_issues" : "synced",
    permitId: permit.id,
    folio: String(permit.fields.folio ?? ""),
    syncedAt: permit.offline?.syncedAt ?? permit.createdAt,
    events,
  };
}

const pngPrefix = "data:image/png;base64,";

function is_valid_time(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(new Date(value).getTime());
}

/** Valida la forma de un evento recibido; los que no la cumplen se ignoran (el cliente de este sistema no los genera). */
function is_capture_event(value: unknown): value is CaptureEvent {
  if (typeof value !== "object" || value === null) return false;
  const event = value as Record<string, unknown>;
  if (typeof event.eventId !== "string" || !uuidPattern.test(event.eventId) || !is_valid_time(event.capturedAt)) return false;
  switch (event.type) {
    case "sign":
      return (
        typeof event.key === "string" &&
        event.key.length > 0 &&
        event.key.length <= 40 &&
        typeof event.image === "string" &&
        event.image.startsWith(pngPrefix) &&
        typeof event.contentHash === "string"
      );
    case "reading":
      return (
        typeof event.values === "object" &&
        event.values !== null &&
        Object.values(event.values).every((entry) => typeof entry === "number")
      );
    case "movement":
      return typeof event.position === "number" && (event.kind === "entry" || event.kind === "exit");
    case "close":
      return true;
    case "post_inspection":
      return event.result === "yes" || event.result === "no";
    default:
      return false;
  }
}

/** ¿Es la firma de un participante o ejecutante? Estas firmas no dependen de la autorización del permiso. */
function is_participant_sign(event: CaptureEvent): boolean {
  return event.type === "sign" && (event.key.startsWith("participant_") || event.key.startsWith("executor_participant_"));
}

/**
 * Orden en que se aplican los eventos: las firmas de participantes y ejecutantes primero y el resto después, cada
 * grupo por hora de captura. En línea el responsable firma cuando ya firmaron todos los participantes; en campo
 * el autor puede firmar primero (el dispositivo no lo impide), y aplicarlo en ese orden haría que el servidor
 * rechazara la autorización. La hora de captura de cada firma se conserva tal cual.
 */
export function order_capture_events(events: CaptureEvent[]): CaptureEvent[] {
  return [...events].sort((first, second) => {
    const rank = Number(!is_participant_sign(first)) - Number(!is_participant_sign(second));
    return rank !== 0 ? rank : first.capturedAt.localeCompare(second.capturedAt);
  });
}

/**
 * Aplica las firmas capturadas, en orden de captura. Cada evento es idempotente (`eventId`): uno ya recibido no se
 * repite. Una firma cuyo contenido cambió respecto de lo que firmó (huella distinta) o que no cumple las reglas
 * de firma se rechaza sin afectar a las demás; el permiso queda creado y el resultado se reporta.
 */
async function apply_events(permit: WorkPermit, session: EmployeeSession, payload: CapturePayload): Promise<CaptureEventOutcome[]> {
  const { offlineEvents } = get_repositories();
  const actor = get_actor_from_session(session);
  const contentHash = await compute_content_hash(payload.entries);
  const outcomes: CaptureEventOutcome[] = [];
  const ordered = order_capture_events(payload.events.filter(is_capture_event));

  for (const event of ordered) {
    const recorded = await offlineEvents.find_by_client_event_id(event.eventId);
    if (recorded) {
      outcomes.push({ eventId: event.eventId, result: "duplicado", errorCode: recorded.errorCode });
      continue;
    }

    let errorCode: string | null = null;
    const info = { capturedAt: new Date(event.capturedAt).toISOString(), capturedBy: session.employeeNumber };
    if (event.type === "sign") {
      if (event.contentHash !== contentHash) {
        errorCode = "content_mismatch";
      } else if (permit.permitTypeSlug === jsaSlug) {
        // Cada firma se revalida con las reglas del servidor (rol, autor, orden, una sola firma por apartado).
        const signed = await sign_jsa_record(permit.id, event.key, event.image, actor, info);
        if (!signed.ok) errorCode = signed.target === "detail" ? (signed.errorCode ?? "rejected") : "rejected";
      } else {
        const signed = await sign_permit_offline(permit.id, event.key, event.image, actor, info, event.extension);
        if (!signed.ok) errorCode = signed.errorCode;
      }
    } else {
      const done = await apply_operation_event(permit.id, event as OperationEvent, actor, { capturedBy: session.employeeNumber });
      if (!done.ok) errorCode = done.errorCode;
    }

    await offlineEvents.append({
      clientEventId: event.eventId,
      permitId: permit.id,
      permitClientId: payload.clientId,
      type: event.type,
      key: event.type === "sign" ? event.key : null,
      deviceId: payload.deviceId,
      capturedAt: new Date(event.capturedAt).toISOString(),
      appliedAt: new Date().toISOString(),
      result: errorCode ? "rechazado" : "aplicado",
      errorCode,
    });
    outcomes.push({ eventId: event.eventId, result: errorCode ? "rechazado" : "aplicado", errorCode });
  }
  return outcomes;
}
