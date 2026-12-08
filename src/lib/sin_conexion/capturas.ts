import { jsaSlug } from "@/config/jsa";
import { fieldServiceRoleCode } from "@/config/permisos";
import type { EmployeeSession } from "@/lib/auth/sesion";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_actor_from_session } from "@/lib/permisos/actor";
import { create_jsa_record } from "@/lib/permisos/jsa_servicio";
import { check_offline_grant } from "./autorizacion";
import { entries_to_form_data, is_entries } from "./entradas";
import { offlineSchemaVersion, type CapturePayload, type CaptureResponse } from "./tipos";

/** Diferencia máxima razonable entre el reloj del dispositivo y el del servidor; más allá solo se marca en la auditoría. */
export const maxClockSkewMs = 24 * 60 * 60 * 1000;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  if (permitTypeSlug !== jsaSlug) return { ok: false, errorCode: "permit_type_unsupported" };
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
    return {
      status: "synced",
      permitId: previous.id,
      folio: String(previous.fields.folio ?? ""),
      syncedAt: previous.offline?.syncedAt ?? previous.createdAt,
      events: [],
    };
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

  const created = await create_jsa_record(entries_to_form_data(payload.entries), get_actor_from_session(session), {
    clientId: payload.clientId,
    deviceId: payload.deviceId,
    capturedAt: payload.capturedAt,
    provisionalFolio: payload.provisionalFolio,
    dataVersion: payload.dataVersion,
    clockSkew,
  });
  if (!created.ok) return { status: "rejected", errorCode: created.errorCode };

  return {
    status: "synced",
    permitId: created.permit.id,
    folio: String(created.permit.fields.folio ?? ""),
    syncedAt: created.permit.offline?.syncedAt ?? created.permit.createdAt,
    events: [],
  };
}
