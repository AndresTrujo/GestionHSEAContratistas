import { contratistasEs } from "@/config/mensajes/contratistas";
import { otherContractorTypeCode } from "@/config/tipos_contratista";
import type { Locale } from "@/config/idiomas";
import type { Translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";

/**
 * Nombres traducidos de los catálogos de contratistas (se guardan por código; solo se traducen al mostrarlos).
 * Un código que ya no está en el catálogo (registros anteriores) se muestra tal cual.
 */
const catalogs = contratistasEs.contractors;

export function get_document_type_label(t: Translator, code: string): string {
  return is_message_key(catalogs.documentTypes, code) ? t(`contractors.documentTypes.${code}`) : code;
}

export function get_work_type_label(t: Translator, code: string): string {
  return is_message_key(catalogs.workTypes, code) ? t(`contractors.workTypes.${code}`) : code;
}

export function get_equipment_type_label(t: Translator, code: string): string {
  return is_message_key(catalogs.equipmentTypes, code) ? t(`contractors.equipmentTypes.${code}`) : code;
}

/** Giro para mostrar: "Otro" lleva a continuación lo que el proveedor escribió (texto capturado, sin traducir). */
export function get_contractor_type_label(t: Translator, code: string, otherContractorType: string | null): string {
  const label = is_message_key(catalogs.contractorTypes, code) ? t(`contractors.contractorTypes.${code}`) : code;
  return code === otherContractorTypeCode && otherContractorType ? `${label}: ${otherContractorType}` : label;
}

/** Lista legible en el idioma de la pantalla ("a, b y c" / "a, b and c"). */
export function format_list(items: string[], locale: Locale): string {
  return new Intl.ListFormat(locale === "en" ? "en-US" : "es-MX", { style: "long", type: "conjunction" }).format(items);
}
