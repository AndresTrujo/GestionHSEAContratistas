import { cache } from "react";
import { get_repositories } from "./proveedor_datos";

/**
 * Lecturas que varias partes de una misma pantalla repiten (sesión, layout, página, componentes). Se consultan una
 * vez por petición al renderizar; en acciones de servidor `cache` no memoriza y siempre se lee de la BD.
 */
export const find_employee_once = cache((employeeNumber: string) =>
  get_repositories().employees.find_by_number(employeeNumber),
);

export const list_current_assignments_once = cache((employeeNumber: string) =>
  get_repositories().access.list_assignments_by_employee(employeeNumber, { onlyCurrent: true }),
);
