import type { TfsEmployeeOption } from "@/lib/permisos/ejecutantes";
import type { OfflineTfsEmployee } from "../tipos";

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

const minQueryLength = 2;

/**
 * Búsqueda de empleados TFS sobre el paquete descargado (nombre, número o puesto, sin acentos ni mayúsculas).
 * Misma forma de resultado que `search_tfs_employees`, para inyectarla en los selectores.
 */
export function search_offline_employees(
  employees: readonly OfflineTfsEmployee[],
  query: string,
  limit = 20,
): TfsEmployeeOption[] {
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  if (terms.length === 0 || query.trim().length < minQueryLength) return [];
  const found: TfsEmployeeOption[] = [];
  for (const employee of employees) {
    const haystack = normalize(`${employee.employeeNumber} ${employee.name} ${employee.job}`);
    if (terms.every((term) => haystack.includes(term))) {
      found.push({ employeeNumber: employee.employeeNumber, name: employee.name, job: employee.job, department: employee.department });
      if (found.length >= limit) break;
    }
  }
  return found;
}
