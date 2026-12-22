/** Resultado de una lectura que se comparte durante un tiempo corto (por proceso). */
export interface ShortCache<T> {
  get: () => Promise<T>;
  /** Descarta lo guardado: la siguiente lectura va a la BD. Llamar después de confirmar la mutación. */
  invalidate: () => void;
}

/**
 * Guarda el resultado de `load` durante `ttlMs`. Mientras una carga está en curso, quienes la piden comparten la
 * misma consulta (una sola conexión del pool) en lugar de lanzar cada uno la suya. Un error no se guarda.
 * Si se invalida con una carga en curso, quienes ya la esperaban reciben ese resultado, pero no queda guardado.
 */
export function create_short_cache<T>(load: () => Promise<T>, ttlMs: number): ShortCache<T> {
  let current: { value: Promise<T>; expiresAt: number } | null = null;
  return {
    get() {
      if (current && current.expiresAt > Date.now()) return current.value;
      const entry = { value: load(), expiresAt: Number.POSITIVE_INFINITY };
      current = entry;
      entry.value.then(
        () => {
          entry.expiresAt = Date.now() + ttlMs;
        },
        () => {
          if (current === entry) current = null;
        },
      );
      return entry.value;
    },
    invalidate() {
      current = null;
    },
  };
}
