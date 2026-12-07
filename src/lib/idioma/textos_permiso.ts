import { es } from "@/config/mensajes/es";
import { jsaApprovalSignatures, jsaSlug, type JsaApprovalKey } from "@/config/jsa";
import { find_permit_type } from "@/config/tipos_permiso";
import { heightsSlug } from "@/config/trabajos_alturas";
import { confinedSlug } from "@/config/espacios_confinados";
import { stopSlug } from "@/config/observacion_stop";
import { phoneSlug } from "@/config/ingreso_celular";
import { hotWorkSlug } from "@/config/trabajos_calientes";
import type { Translator } from "@/lib/idioma/idioma";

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

/** Nombre del tipo de permiso en el idioma del traductor (el del catálogo si no hay traducción). */
export function get_permit_type_name(t: Translator, permitTypeSlug: string): string | null {
  if (is_permit_type_message_slug(permitTypeSlug)) return t(`permits.types.${permitTypeSlug}.name`);
  return find_permit_type(permitTypeSlug)?.name ?? null;
}

/**
 * Nombre de un paso de firma en el idioma del traductor. `fallback` es la etiqueta de la configuración
 * (en español), que se usa en los pasos que todavía no tienen traducción.
 */
export function get_signature_name(t: Translator, permitTypeSlug: string, key: string, fallback: string): string {
  if (permitTypeSlug === jsaSlug) {
    // En el JSA, lo que no es autorización es la firma de un participante.
    return is_jsa_approval_key(key) ? t(`jsa.approvals.${key}.label`) : t("pendingSignatures.participant");
  }
  if (permitTypeSlug === heightsSlug && is_message_key(es.heights.approvals, key)) return t(`heights.approvals.${key}`);
  if (permitTypeSlug === hotWorkSlug && is_message_key(es.hotWork.approvals, key)) return t(`hotWork.approvals.${key}`);
  if (permitTypeSlug === confinedSlug && is_message_key(es.confined.signatures, key)) return t(`confined.signatures.${key}`);
  if (permitTypeSlug === stopSlug && is_message_key(es.stop.signatures, key)) return t(`stop.signatures.${key}`);
  if (permitTypeSlug === phoneSlug && is_message_key(es.cellPhone.signatures, key)) return t(`cellPhone.signatures.${key}`);
  return fallback;
}
