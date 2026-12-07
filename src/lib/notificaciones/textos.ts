import { get_signature_label, type ExpectedSignature } from "@/config/notificaciones";
import type { WorkPermit } from "@/domain/permisos";
import type { Translator } from "@/lib/idioma/idioma";
import { get_permit_type_name, get_signature_name } from "@/lib/idioma/textos_permiso";

/** Piezas de texto de los avisos push, armadas en el idioma de cada dispositivo. */

/** Tipo y folio del permiso en el idioma del traductor (p. ej. "Hot work permit TC-2026-0001"). */
export function describe_permit(t: Translator, permit: WorkPermit): string {
  const folio = permit.fields.folio;
  const typeName = get_permit_type_name(t, permit.permitTypeSlug) ?? t("pushMessages.permitFallback");
  return typeof folio === "string" && folio ? `${typeName} ${folio}` : typeName;
}

export function get_folio(t: Translator, permit: WorkPermit): string {
  const folio = permit.fields.folio;
  return typeof folio === "string" && folio ? folio : (get_permit_type_name(t, permit.permitTypeSlug) ?? t("pushMessages.yourPermit"));
}

/** Nombre del paso de firma en el idioma del traductor. */
export function name_signature(t: Translator, permit: WorkPermit, signature: ExpectedSignature): string {
  return get_signature_name(t, permit.permitTypeSlug, signature.key, signature.label);
}

/** "Firmó: X." y, si quedan pasos, "Faltan: Y, Z." */
export function describe_progress(t: Translator, permit: WorkPermit, signedKey: string, pending: ExpectedSignature[]): string {
  const signed = t("pushMessages.signed", {
    signature: get_signature_name(t, permit.permitTypeSlug, signedKey, get_signature_label(permit, signedKey)),
  });
  if (pending.length === 0) return signed;
  const list = pending.map((item) => name_signature(t, permit, item)).join(", ");
  return `${signed} ${t("pushMessages.missing", { count: pending.length, list })}`;
}
