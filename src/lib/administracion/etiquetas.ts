import type { RoleScope } from "@/domain/acceso";
import type { AreaRef, CommandLine, Department, Subdepartment } from "@/domain/organizacion";
import { administracionEs } from "@/config/mensajes/administracion";
import type { Translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";

export type { Translator };

export interface OrganizationCatalog {
  lines: CommandLine[];
  departments: Department[];
  subdepartments: Subdepartment[];
}

/** Alcances de un rol en el orden en que se ofrecen; su texto está en `admin.scopes`. */
export const roleScopes: readonly RoleScope[] = ["GLOBAL", "LINEA_MANDO", "DEPARTAMENTO", "SUBDEPARTAMENTO"];

/** Texto legible de un área: "Departamento: Seguridad" o "Toda la organización". */
export function describe_area(area: AreaRef, catalog: OrganizationCatalog, t: Translator): string {
  if (area.subdepartmentId !== null) {
    const subdepartment = catalog.subdepartments.find((s) => s.id === area.subdepartmentId);
    const department = catalog.departments.find((d) => d.id === subdepartment?.departmentId);
    const name = subdepartment?.name ?? String(area.subdepartmentId);
    return department
      ? t("admin.area.subdepartmentIn", { name, department: department.name })
      : t("admin.area.subdepartment", { name });
  }
  if (area.departmentId !== null) {
    const name = catalog.departments.find((d) => d.id === area.departmentId)?.name ?? String(area.departmentId);
    return t("admin.area.department", { name });
  }
  if (area.commandLineId !== null) {
    const name = catalog.lines.find((l) => l.id === area.commandLineId)?.name ?? String(area.commandLineId);
    return t("admin.area.commandLine", { name });
  }
  return t("admin.scopes.GLOBAL");
}

/** Nombre visible de un rol: los de sistema se traducen por código; los demás conservan el nombre guardado. */
export function get_role_name(code: string, storedName: string, t: Translator): string {
  return is_message_key(administracionEs.admin.roleNames, code) ? t(`admin.roleNames.${code}`) : storedName;
}

/** Fecha ISO o AAAA-MM-DD a "dd/mm/aaaa" (sin cambiar de día por zona horaria). */
export function format_date(value: string | null): string {
  if (!value) return "—";
  const [date = ""] = value.split("T");
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}
