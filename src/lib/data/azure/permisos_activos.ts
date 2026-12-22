import type { WorkPermit } from "@/domain/permisos";
import { create_short_cache, type ShortCache } from "./cache_corto";

/**
 * Permisos en curso compartidos entre personas: el inicio y "Pendientes de mi firma" piden la misma lista completa en
 * cada visita. Las mutaciones de este proceso la invalidan; con varias instancias, un cambio hecho en otra tarda como
 * máximo este tiempo en verse aquí (solo afecta al listado: al firmar siempre se relee el permiso).
 */
const activePermitsTtlMs = 15_000;
const caches = new Map<string, ShortCache<WorkPermit[]>>();

export async function get_shared_active_permits(key: string, load: () => Promise<WorkPermit[]>): Promise<WorkPermit[]> {
  let cache = caches.get(key);
  if (!cache) {
    cache = create_short_cache(load, activePermitsTtlMs);
    caches.set(key, cache);
  }
  return [...(await cache.get())];
}

/** Llamar tras confirmar cualquier cambio en un permiso o en sus firmas. */
export function invalidate_active_permits(): void {
  for (const cache of caches.values()) cache.invalidate();
}
