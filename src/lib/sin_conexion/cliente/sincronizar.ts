import { offlineApiBase, type CapturePayload, type CaptureResponse } from "../tipos";
import { notify_inbox_changed, type OfflineStore } from "./base_local";
import { apply_sync_outcome, get_purgeable, get_upload_queue, mark_sending, type OfflineCapture, type SyncOutcome } from "./estados";

export interface SyncSummary {
  /** Capturas que se intentaron subir. */
  attempted: number;
  synced: number;
  withIssues: number;
  rejected: number;
  /** Quedaron pendientes (sin red, error del servidor o sesión vencida). */
  pending: number;
  /** El servidor pidió iniciar sesión: hay que ir a /login y regresar a la bandeja. */
  sessionRequired: boolean;
  /** Otra pestaña ya está sincronizando. */
  skipped: boolean;
}

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export function make_payload(capture: OfflineCapture): CapturePayload {
  return {
    schemaVersion: capture.schemaVersion,
    clientId: capture.clientId,
    permitTypeSlug: capture.permitTypeSlug,
    deviceId: capture.deviceId,
    capturedAt: capture.capturedAt,
    provisionalFolio: capture.provisionalFolio,
    dataVersion: capture.dataVersion,
    entries: capture.entries,
    events: capture.events,
    offlineGrant: capture.offlineGrant,
  };
}

/** Sube una captura y devuelve lo que el cliente vio (red, HTTP o respuesta del servidor). */
export async function upload_capture(capture: OfflineCapture, fetch_impl: FetchLike): Promise<SyncOutcome> {
  let response: Response;
  try {
    response = await fetch_impl(`${offlineApiBase}/capturas`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(make_payload(capture)),
    });
  } catch {
    return { kind: "network" };
  }
  if (response.status === 401 || response.status >= 500) return { kind: "http", status: response.status };
  try {
    const body = (await response.json()) as CaptureResponse;
    return { kind: "response", response: body };
  } catch {
    return { kind: "http", status: response.status };
  }
}

const emptySummary: SyncSummary = { attempted: 0, synced: 0, withIssues: 0, rejected: 0, pending: 0, sessionRequired: false, skipped: false };

/**
 * Sube las capturas pendientes del empleado, una por una y en orden de captura. Con Web Locks, dos pestañas no
 * suben a la vez; un fallo de red o una sesión vencida detienen la cola sin perder nada.
 */
export async function sync_inbox(
  store: OfflineStore,
  employeeNumber: string,
  options: { fetch_impl?: FetchLike; now?: () => Date } = {},
): Promise<SyncSummary> {
  const run = () => sync_inbox_locked(store, employeeNumber, options);
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!locks) return run();
  const result = await locks.request("hsea-sincronizar-bandeja", { ifAvailable: true }, async (lock) => (lock ? run() : null));
  return result ?? { ...emptySummary, skipped: true };
}

async function sync_inbox_locked(
  store: OfflineStore,
  employeeNumber: string,
  options: { fetch_impl?: FetchLike; now?: () => Date },
): Promise<SyncSummary> {
  const fetch_impl: FetchLike = options.fetch_impl ?? ((input, init) => fetch(input, init));
  const now = options.now ?? (() => new Date());
  const summary: SyncSummary = { ...emptySummary };

  // Una captura que quedó "enviando" (cierre de la app a medias) se reintenta: el servidor es idempotente.
  const queue = get_upload_queue(await store.list_captures(employeeNumber));
  for (const queued of queue) {
    const sending = mark_sending(queued, now().toISOString());
    await store.put_capture(sending);
    summary.attempted += 1;

    const outcome = await upload_capture(sending, fetch_impl);
    const updated = apply_sync_outcome(sending, outcome, now().toISOString());
    await store.put_capture(updated);
    await store.log_sync({
      clientId: updated.clientId,
      at: now().toISOString(),
      outcome: updated.status,
      detail: updated.lastError,
    });

    if (updated.status === "sincronizado") summary.synced += 1;
    else if (updated.status === "con_observaciones") summary.withIssues += 1;
    else if (updated.status === "rechazado") summary.rejected += 1;
    else {
      summary.pending += 1;
      if (updated.lastError === "session_required") summary.sessionRequired = true;
      // Sin red o con el servidor caído, el resto fallaría igual: se detiene y se reintenta después.
      if (updated.lastError === "network" || updated.lastError === "server_error" || updated.lastError === "session_required") {
        summary.pending += queue.length - queue.indexOf(queued) - 1;
        break;
      }
    }
  }

  // Depura las sincronizadas con más de 30 días; nunca una pendiente.
  for (const old of get_purgeable(await store.list_captures(employeeNumber), now().toISOString())) {
    await store.delete_capture(old.clientId);
  }
  notify_inbox_changed();
  return summary;
}
