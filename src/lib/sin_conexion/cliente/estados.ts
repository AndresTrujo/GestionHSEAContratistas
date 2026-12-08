import type { CaptureEntry } from "../entradas";
import type { CaptureEvent, CaptureEventOutcome, CaptureResponse, CaptureSignEvent } from "../tipos";
import { offlineSchemaVersion } from "../tipos";

/**
 * Máquina de estados de la bandeja (sin acceso a IndexedDB, para poder probarla):
 *
 *   pendiente ──► enviando ──► sincronizado
 *       ▲             │
 *       └── reintento ◄┤ red / 5xx / sesión vencida
 *                     ├► con_observaciones (subido; algún evento falló)
 *                     └► rechazado (error de validación; se edita y vuelve a pendiente)
 */
export type CaptureStatus = "pendiente" | "enviando" | "sincronizado" | "con_observaciones" | "rechazado";

export interface CaptureResult {
  permitId: string;
  folio: string;
  syncedAt: string;
  events: CaptureEventOutcome[];
}

/** Una captura guardada en el dispositivo, a nombre del empleado dueño del paquete (D7). */
export interface OfflineCapture {
  clientId: string;
  schemaVersion: number;
  permitTypeSlug: string;
  employeeNumber: string;
  deviceId: string;
  capturedAt: string;
  provisionalFolio: string;
  dataVersion: string;
  entries: CaptureEntry[];
  events: CaptureEvent[];
  offlineGrant: string;
  /** En captura de firmas: no se sube hasta pulsar "Terminar y subir". */
  hold?: boolean;
  status: CaptureStatus;
  attempts: number;
  lastAttemptAt: string | null;
  lastError: string | null;
  result: CaptureResult | null;
}

/** Resultado de un intento de subida, tal como lo vio el cliente. */
export type SyncOutcome =
  | { kind: "response"; response: CaptureResponse }
  | { kind: "network" }
  | { kind: "http"; status: number };

export function create_capture(input: {
  clientId: string;
  permitTypeSlug: string;
  employeeNumber: string;
  deviceId: string;
  capturedAt: string;
  provisionalFolio: string;
  dataVersion: string;
  entries: CaptureEntry[];
  offlineGrant: string;
}): OfflineCapture {
  return {
    ...input,
    schemaVersion: offlineSchemaVersion,
    events: [],
    status: "pendiente",
    attempts: 0,
    lastAttemptAt: null,
    lastError: null,
    result: null,
  };
}

/** Folio provisional: `JSA-OFF-<4 caracteres del dispositivo>-<n>`. */
export function make_provisional_folio(prefix: string, deviceId: string, sequence: number): string {
  const short = deviceId.replace(/-/g, "").slice(0, 4).toUpperCase();
  return `${prefix}-OFF-${short}-${String(sequence).padStart(3, "0")}`;
}

export function mark_sending(capture: OfflineCapture, nowIso: string): OfflineCapture {
  return { ...capture, status: "enviando", attempts: capture.attempts + 1, lastAttemptAt: nowIso };
}

/** Aplica el resultado de un intento. Una pendiente nunca se pierde: ante cualquier duda vuelve a `pendiente`. */
export function apply_sync_outcome(capture: OfflineCapture, outcome: SyncOutcome, nowIso: string): OfflineCapture {
  const base = { ...capture, lastAttemptAt: nowIso };
  if (outcome.kind === "network") return { ...base, status: "pendiente", lastError: "network" };
  if (outcome.kind === "http") {
    // Sesión vencida: no cuenta como intento fallido, solo falta iniciar sesión.
    if (outcome.status === 401) return { ...base, status: "pendiente", attempts: Math.max(0, capture.attempts - 1), lastError: "session_required" };
    return { ...base, status: "pendiente", lastError: outcome.status >= 500 ? "server_error" : `http_${outcome.status}` };
  }
  const { response } = outcome;
  if ("permitId" in response) {
    return {
      ...base,
      status: response.status === "synced" ? "sincronizado" : "con_observaciones",
      lastError: null,
      result: { permitId: response.permitId, folio: response.folio, syncedAt: response.syncedAt, events: response.events },
    };
  }
  if (response.status === "rejected") return { ...base, status: "rechazado", lastError: response.errorCode };
  return { ...base, status: "pendiente", lastError: "errorCode" in response ? response.errorCode : "server_error" };
}

/** Corrige una captura rechazada: se reemplaza su contenido y vuelve a la cola. Las demás no se pueden editar. */
export function resubmit_rejected(capture: OfflineCapture, entries: CaptureEntry[]): OfflineCapture {
  if (capture.status !== "rechazado") throw new Error("Solo se puede corregir una captura rechazada");
  return { ...capture, entries, events: [], hold: true, status: "pendiente", lastError: null, result: null };
}

/** Las capturas pendientes, en orden de captura. */
export function get_upload_queue(captures: readonly OfflineCapture[]): OfflineCapture[] {
  return captures
    .filter((capture) => !capture.hold && (capture.status === "pendiente" || capture.status === "enviando"))
    .sort((first, second) => first.capturedAt.localeCompare(second.capturedAt));
}

/** Retención de las sincronizadas (folio definitivo y enlace); después se depuran. Nunca se borra una pendiente. */
export const syncedRetentionDays = 30;

export function get_purgeable(captures: readonly OfflineCapture[], nowIso: string): OfflineCapture[] {
  const limit = new Date(nowIso).getTime() - syncedRetentionDays * 24 * 60 * 60 * 1000;
  return captures.filter(
    (capture) =>
      (capture.status === "sincronizado" || capture.status === "con_observaciones") &&
      capture.result !== null &&
      new Date(capture.result.syncedAt).getTime() < limit,
  );
}

/**
 * Agrega un evento a la captura: la firma de un mismo apartado se reemplaza, las demás operaciones se acumulan. Una
 * captura ya subida vuelve a la cola para enviar solo lo nuevo (el servidor ignora los eventos que ya recibió).
 */
export function add_capture_event(capture: OfflineCapture, event: CaptureEvent): OfflineCapture {
  if (capture.status === "enviando" || capture.status === "rechazado") throw new Error("La captura no admite eventos en este estado");
  const events = [...capture.events.filter((item) => !(event.type === "sign" && item.type === "sign" && item.key === event.key)), event];
  const wasUploaded = capture.status === "sincronizado" || capture.status === "con_observaciones";
  return { ...capture, events, ...(wasUploaded ? { status: "pendiente" as const, lastError: null } : {}) };
}

/** Compatibilidad: firma de un apartado antes de subir. */
export function add_sign_event(capture: OfflineCapture, event: CaptureSignEvent): OfflineCapture {
  if (capture.status !== "pendiente") throw new Error("Solo se firma una captura que aún no se sube");
  return add_capture_event(capture, event);
}

/** Termina la captura de firmas: la captura entra a la cola de subida. */
export function release_capture(capture: OfflineCapture): OfflineCapture {
  return { ...capture, hold: false };
}
