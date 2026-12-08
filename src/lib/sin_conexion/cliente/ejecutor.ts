import { get_offline_store } from "./base_local";
import { download_offline_package, is_package_stale } from "./preparar";
import { sync_inbox, type SyncSummary } from "./sincronizar";

const syncTag = "hsea-bandeja";
const localeKey = "hsea-offline-locale";

/** Sube las capturas pendientes del empleado activo del dispositivo; null si no hay empleado o no hay red. */
export async function run_sync(): Promise<SyncSummary | null> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
  const store = await get_offline_store();
  const employeeNumber = await store.get_active_employee();
  if (!employeeNumber) return null;
  return sync_inbox(store, employeeNumber);
}

/** Pide al navegador que sincronice cuando regrese la red, aun con la aplicación cerrada (donde se soporta). */
export async function request_background_sync(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.ready;
    const syncManager = (registration as (ServiceWorkerRegistration & { sync?: { register: (tag: string) => Promise<void> } }) | undefined)?.sync;
    await syncManager?.register(syncTag);
  } catch {
    // Sin Background Sync se sincroniza al abrir la aplicación o al volver la red.
  }
}

/**
 * Con sesión y conexión: mantiene al día el paquete y las pantallas guardadas (al cambiar el idioma, o si el
 * paquete tiene más de un día). Solo actúa si este dispositivo ya fue preparado por la persona de la sesión.
 */
export async function refresh_if_needed(locale: string, sessionEmployee: string): Promise<void> {
  if (navigator.onLine === false) return;
  const store = await get_offline_store();
  const stored = await store.get_package(sessionEmployee);
  if (!stored) return;
  const localeChanged = localStorage.getItem(localeKey) !== locale;
  const oneDayMs = 24 * 60 * 60 * 1000;
  const old = Date.now() - new Date(stored.package.generatedAt).getTime() > oneDayMs;
  if (!localeChanged && !old) return;
  const result = await download_offline_package({ warm: true });
  if (result.ok) localStorage.setItem(localeKey, locale);
}

export { is_package_stale };
