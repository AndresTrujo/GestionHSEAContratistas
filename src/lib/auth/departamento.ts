import { hseaDepartmentName } from "@/config/permisos";
import { find_employee_once } from "@/lib/data/consultas_peticion";
import { get_repositories } from "@/lib/data/proveedor_datos";

/** ¿Es un empleado TFS activo del departamento HSEA? (mismo criterio que las verificaciones de los permisos) */
export async function is_hsea_department_employee(employeeNumber: string): Promise<boolean> {
  const { organization } = get_repositories();
  const [employee, departments] = await Promise.all([
    find_employee_once(employeeNumber),
    organization.list_departments(),
  ]);
  if (!employee || !employee.active) return false;
  const hsea = departments.find((department) => department.name.trim().toUpperCase() === hseaDepartmentName);
  return hsea !== undefined && employee.departmentId === hsea.id;
}
