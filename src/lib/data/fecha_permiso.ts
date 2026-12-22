import type { WorkPermit } from "@/domain/permisos";
import { get_date_mx } from "./identidad";

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Fecha del permiso (YYYY-MM-DD): la capturada en el formato o, si no hay, la de creación en Ciudad de México.
 * El listado de Azure aplica la misma regla en SQL (`permitDateSql` en repos_permisos_azure.ts).
 */
export function get_permit_date(permit: WorkPermit): string {
  const captured = permit.fields.date;
  return typeof captured === "string" && isoDatePattern.test(captured) ? captured : get_date_mx(permit.createdAt);
}
