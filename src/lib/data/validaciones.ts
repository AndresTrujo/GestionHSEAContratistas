import type { ProviderOrigin } from "@/config/documentos_contratista";
import { ValidationError } from "./errores";

/** Validaciones de formato compartidas por las implementaciones de datos (memoria y Azure SQL). */
export const taxIdPattern = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
/** EIN de Estados Unidos (proveedores extranjeros): 9 dígitos, con o sin guion tras los dos primeros. */
export const einPattern = /^(\d{2})-?(\d{7})$/;
export const curpPattern = /^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/;
export const nssPattern = /^\d{11}$/;
/** Pasaporte: hasta 9 letras y dígitos (norma OACI), con al menos un dígito. */
export const passportPattern = /^(?=.*\d)[A-Z0-9]{5,9}$/;
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const datePattern = /^\d{4}-\d{2}-\d{2}$/;
export const sha256Pattern = /^[0-9a-f]{64}$/;

export function require_text(value: string | null | undefined, label: string): string {
  const text = value?.trim() ?? "";
  if (!text) throw new ValidationError(`${label} es obligatorio`);
  return text;
}

/**
 * Valida el número fiscal de una empresa (RFC mexicano o EIN de EE. UU.) y lo devuelve en su forma única:
 * RFC en mayúsculas y EIN como XX-XXXXXXX, para que la misma empresa no se registre dos veces.
 */
export function normalize_tax_id(value: string | null | undefined): string {
  const taxId = require_text(value, "El RFC o EIN").toUpperCase();
  const ein = einPattern.exec(taxId);
  if (ein) return `${ein[1]}-${ein[2]}`;
  if (!taxIdPattern.test(taxId)) throw new ValidationError("El RFC o EIN no tiene un formato válido");
  return taxId;
}

/** Un proveedor registrado con EIN es extranjero; con RFC, nacional. */
export function get_provider_origin(taxId: string): ProviderOrigin {
  return einPattern.test(taxId) ? "EXTRANJERO" : "NACIONAL";
}

export type EmployeeIdentity =
  | { curp: string; nss: string; passport: null }
  | { curp: null; nss: null; passport: string };

/** Valida y normaliza la identificación de un colaborador: CURP y NSS, o solo pasaporte si es extranjero. */
export function normalize_employee_identity(input: {
  curp: string | null;
  nss: string | null;
  passport?: string | null;
}): EmployeeIdentity {
  const passport = (input.passport ?? "").replace(/[\s-]+/g, "").toUpperCase();
  if (passport) {
    if (optional_text(input.curp) || optional_text(input.nss)) {
      throw new ValidationError("Indica la CURP y el NSS, o solo el pasaporte si es personal extranjero");
    }
    if (!passportPattern.test(passport)) throw new ValidationError("El pasaporte no tiene un formato válido");
    return { curp: null, nss: null, passport };
  }
  const curp = require_text(input.curp, "La CURP").toUpperCase();
  const nss = require_text(input.nss, "El NSS").replace(/\s+/g, "");
  if (!curpPattern.test(curp)) throw new ValidationError("La CURP no tiene un formato válido");
  if (!nssPattern.test(nss)) throw new ValidationError("El NSS debe tener 11 dígitos");
  return { curp, nss, passport: null };
}

export function optional_text(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  return text || null;
}

export function assert_valid_date(value: string | null, label: string): void {
  if (value !== null && (!datePattern.test(value) || Number.isNaN(Date.parse(value)))) {
    throw new ValidationError(`${label} debe tener formato AAAA-MM-DD`);
  }
}
