/**
 * Una captura guarda el formulario como pares nombre/valor (igual que un `FormData`), así el servidor lo
 * reconstruye y aplica exactamente las mismas reglas que en línea. Solo viajan textos.
 */
export type CaptureEntry = [name: string, value: string];

/** Pares nombre/valor de un `FormData`; los archivos no existen en estos formularios y se descartan. */
export function entries_from_form_data(formData: FormData): CaptureEntry[] {
  const entries: CaptureEntry[] = [];
  formData.forEach((value, name) => {
    if (typeof value === "string") entries.push([name, value]);
  });
  return entries;
}

export function entries_to_form_data(entries: readonly CaptureEntry[]): FormData {
  const formData = new FormData();
  for (const [name, value] of entries) formData.append(name, value);
  return formData;
}

/** ¿Es una lista de pares nombre/valor de texto? (validación de lo recibido en el endpoint.) */
export function is_entries(value: unknown): value is CaptureEntry[] {
  return (
    Array.isArray(value) &&
    value.every((item) => Array.isArray(item) && item.length === 2 && typeof item[0] === "string" && typeof item[1] === "string")
  );
}

/**
 * Huella sha256 (hex) del contenido capturado. Se calcula igual en el dispositivo y en el servidor (Web Crypto):
 * una firma solo se aplica si el contenido que firmó es el que llegó.
 */
export async function compute_content_hash(entries: readonly CaptureEntry[]): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(entries));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
