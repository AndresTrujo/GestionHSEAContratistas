import { es } from "@/config/mensajes/es";
import { jsaApprovalSignatures, type JsaApprovalKey } from "@/config/jsa";

/** Slugs de permiso con nombre, descripción y vigencia traducidos en `permits.types`. */
export type PermitTypeMessageSlug = keyof typeof es.permits.types;

export function is_permit_type_message_slug(slug: string): slug is PermitTypeMessageSlug {
  return Object.hasOwn(es.permits.types, slug);
}

export function is_jsa_approval_key(key: string): key is JsaApprovalKey {
  return jsaApprovalSignatures.some((item) => item.key === key);
}

/** El código (p. ej. el `?error=` de la URL) es una llave de esa tabla de mensajes. */
export function is_message_key<T extends object>(table: T, code: string | undefined): code is Extract<keyof T, string> {
  return code !== undefined && Object.hasOwn(table, code);
}
