/** Consultas simultáneas como máximo en tareas de fondo, para no acaparar el pool de conexiones. */
const defaultBatchSize = 4;

/** Como `Promise.all(items.map(work))`, pero con un máximo de trabajos a la vez. Conserva el orden. */
export async function map_in_batches<T, R>(
  items: T[],
  work: (item: T) => Promise<R>,
  batchSize = defaultBatchSize,
): Promise<R[]> {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += batchSize) {
    results.push(...(await Promise.all(items.slice(start, start + batchSize).map(work))));
  }
  return results;
}
