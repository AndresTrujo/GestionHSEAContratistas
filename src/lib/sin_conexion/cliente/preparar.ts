import { offlineApiBase, type OfflinePackage, type OfflinePackageResponse } from "../tipos";
import { get_offline_store } from "./base_local";

/** Páginas del modo sin conexión que se guardan en caché para abrirlas sin red. */
export const offlinePagePaths = ["/sin-conexion", "/sin-conexion/jsa/nuevo", "/sin-conexion/bandeja", "/sin-conexion/firmar", "/sin-conexion/alturas/nuevo", "/sin-conexion/caliente/nuevo", "/sin-conexion/confinado/nuevo", "/sin-conexion/operar", "/sin-conexion/resumen"];

/** Caché donde el service worker (src/app/sw.ts) busca las páginas del modo sin conexión. */
const offlinePagesCache = "paginas-sin-conexion";

/** Recursos que el modo sin conexión necesita y que solo se guardan en caché cuando se piden por primera vez. */
const assetPaths = ["/fonts/HelveticaNeue-BlackCond.otf", "/iconos/icono-192.png", "/logos/tfs.png"];

/** Plantilla FO-0066 para generar el PDF del JSA en el dispositivo; se guarda junto con las pantallas. */
const jsaTemplatePath = "/api/sin-conexion/v1/plantilla-jsa";

/** Bytes de la plantilla del JSA: de la caché del dispositivo y, si no está, de la red (y se guarda). */
export async function load_jsa_template(): Promise<Uint8Array | null> {
  if (!("caches" in window)) return null;
  const cache = await caches.open(offlinePagesCache);
  let response = await cache.match(jsaTemplatePath);
  if (!response) {
    try {
      const fetched = await fetch(jsaTemplatePath, { credentials: "same-origin" });
      if (!fetched.ok) return null;
      await cache.put(jsaTemplatePath, fetched.clone());
      response = fetched;
    } catch {
      return null;
    }
  }
  return new Uint8Array(await response.arrayBuffer());
}

export type PrepareResult =
  | { ok: true; offlinePackage: OfflinePackage }
  | { ok: false; errorCode: "session_required" | "not_allowed" | "device_revoked" | "device_other_employee" | "network" | "server_error" };

export function is_ios(): boolean {
  // iPadOS se presenta como Mac; se distingue por la pantalla táctil.
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function is_standalone(): boolean {
  const legacy = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return legacy || window.matchMedia("(display-mode: standalone)").matches;
}

/** En iOS la app debe estar en la pantalla de inicio: si no, Safari borra el almacenamiento tras 7 días sin uso. */
export function can_prepare_here(): boolean {
  return !is_ios() || is_standalone();
}

function describe_platform(): string {
  const standalone = is_standalone() ? "app instalada" : "navegador";
  return `${navigator.platform || "dispositivo"} · ${standalone}`.slice(0, 100);
}

/** Vuelve a guardar las páginas del modo sin conexión (con el idioma vigente) y sus recursos. */
export async function warm_offline_pages(): Promise<void> {
  if (!("caches" in window)) return;
  const cache = await caches.open(offlinePagesCache);
  await Promise.allSettled(
    offlinePagePaths.map(async (path) => {
      const response = await fetch(path, { credentials: "same-origin", cache: "no-store" });
      if (response.ok) await cache.put(path, response);
    }),
  );
  await Promise.allSettled(assetPaths.map((path) => fetch(path, { credentials: "same-origin" })));
  await Promise.allSettled([
    fetch(jsaTemplatePath, { credentials: "same-origin" }).then(async (response) => {
      if (response.ok) await cache.put(jsaTemplatePath, response);
    }),
  ]);
}

/**
 * Descarga el paquete de datos de referencia (registra o actualiza el dispositivo) y lo guarda para el empleado
 * de la sesión. Con `warm` también guarda las pantallas del modo sin conexión.
 */
export async function download_offline_package(options: { warm?: boolean } = {}): Promise<PrepareResult> {
  const store = await get_offline_store();
  const deviceId = await store.get_device_id();
  let response: Response;
  try {
    response = await fetch(`${offlineApiBase}/paquete?deviceId=${encodeURIComponent(deviceId)}&platform=${encodeURIComponent(describe_platform())}`, {
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    return { ok: false, errorCode: "network" };
  }
  if (response.status === 401) return { ok: false, errorCode: "session_required" };
  if (response.status === 403) {
    const body = (await response.json().catch(() => null)) as { errorCode?: string } | null;
    return { ok: false, errorCode: body?.errorCode === "device_revoked" ? "device_revoked" : "not_allowed" };
  }
  if (response.status === 409) return { ok: false, errorCode: "device_other_employee" };
  if (!response.ok) return { ok: false, errorCode: "server_error" };

  const { package: offlinePackage } = (await response.json()) as OfflinePackageResponse;
  await store.save_package(offlinePackage);
  await store.set_active_employee(offlinePackage.actor.employeeNumber);
  if (options.warm) {
    await navigator.storage?.persist?.().catch(() => false);
    await warm_offline_pages();
  }
  return { ok: true, offlinePackage };
}

/** Aviso de espacio: porcentaje usado de la cuota del origen, o null si el navegador no lo informa. */
export async function get_storage_usage(): Promise<{ usedBytes: number; quotaBytes: number; ratio: number } | null> {
  const estimate = await navigator.storage?.estimate?.();
  if (!estimate || !estimate.quota) return null;
  const usedBytes = estimate.usage ?? 0;
  return { usedBytes, quotaBytes: estimate.quota, ratio: usedBytes / estimate.quota };
}

/** El paquete tiene más de 30 días: se avisa que conviene conectarse para actualizarlo. */
export const stalePackageDays = 30;

export function is_package_stale(generatedAt: string, now: Date = new Date()): boolean {
  return now.getTime() - new Date(generatedAt).getTime() > stalePackageDays * 24 * 60 * 60 * 1000;
}
