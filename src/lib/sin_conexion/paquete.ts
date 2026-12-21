import { createHash } from "node:crypto";
import { documentTypes } from "@/config/documentos_contratista";
import type { EmployeeSession } from "@/lib/auth/sesion";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_employee_full_name } from "@/lib/data/identidad";
import { get_current_requester_unit } from "@/lib/permisos/unidad_solicitante";
import { load_executor_options } from "@/lib/permisos/ejecutantes";
import { employee_actor } from "@/lib/permisos/actor";
import { create_offline_grant } from "./autorizacion";
import { resolve_green_until } from "@/lib/data/semaforo";
import { offlineSchemaVersion, type OfflinePackage, type OfflineProvider } from "./tipos";

/** Departamento del área "Servicio en campo" (D5): se preselecciona en los formularios sin conexión. */
export const fieldServiceDepartmentName = "Servicio en campo";

/** Códigos de documento que son DC-3 de un trabajo (alturas, confinados, calientes): los que valida el aviso de certificaciones. */
const certificationCodes = new Set(
  documentTypes.filter((type) => type.workTypeCode !== null).map((type) => type.code as string),
);

/**
 * Arma el paquete de datos de referencia de un empleado con el permiso `sin_conexion:usar`: áreas, unidad
 * solicitante, empleados TFS, proveedores con su personal y la vigencia de sus certificaciones (D10), y el
 * grant que acompañará cada captura. No lleva fecha de vencimiento (D2).
 */
export async function build_offline_package(session: EmployeeSession, deviceId: string): Promise<OfflinePackage> {
  const { organization, employees, providerEmployees } = get_repositories();
  const [departments, subdepartments, tfsEmployees, executorOptions, requesterUnit] = await Promise.all([
    organization.list_departments(),
    organization.list_subdepartments(),
    employees.list_active(),
    load_executor_options(employee_actor(session.employeeNumber)),
    get_current_requester_unit(),
  ]);
  const activeDepartments = departments.filter((department) => department.active);
  const departmentNames = new Map(departments.map((department) => [department.id, department.name]));

  // Vigencia de las certificaciones de todo el personal elegible, en un número fijo de consultas.
  const providerIds = executorOptions.providers.map((provider) => provider.id);
  const semaphores = await providerEmployees.list_semaphores_by_providers(providerIds);
  const certificationsByStaff = new Map<number, OfflineProvider["staff"][number]["certifications"]>();
  const greenUntilByStaff = new Map<number, string | null>();
  for (const item of [...semaphores.values()].flat()) {
    if (item.subject.kind !== "EMPLEADO_PROVEEDOR") continue;
    greenUntilByStaff.set(item.subject.providerEmployeeId, resolve_green_until(item.requirements));
    certificationsByStaff.set(
      item.subject.providerEmployeeId,
      item.requirements
        .filter((requirement) => certificationCodes.has(requirement.documentTypeCode))
        .map((requirement) => ({
          documentTypeCode: requirement.documentTypeCode,
          status: requirement.status,
          validUntil: requirement.validUntil,
        })),
    );
  }

  const providers: OfflineProvider[] = executorOptions.providers.map((provider) => ({
    id: provider.id,
    name: provider.name,
    staff: provider.staff.map((member) => ({
      id: member.id,
      name: member.name,
      semaphore: member.semaphore,
      workTypes: member.workTypes,
      certifications: certificationsByStaff.get(member.id) ?? [],
      greenUntil: greenUntilByStaff.get(member.id) ?? null,
    })),
  }));

  const content = {
    departments: activeDepartments.map((department) => [department.id, department.name]),
    subdepartments: subdepartments.filter((item) => item.active).map((item) => [item.id, item.departmentId, item.name]),
    requesterUnit,
    tfs: tfsEmployees.map((employee) => [employee.employeeNumber, employee.jobTitle, employee.departmentId]),
    providers: providers.map((provider) => [provider.id, provider.staff.map((member) => [member.id, member.semaphore, member.certifications, member.greenUntil])]),
  };
  const dataVersion = createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 16);
  const generatedAt = new Date().toISOString();

  return {
    schemaVersion: offlineSchemaVersion,
    generatedAt,
    dataVersion,
    deviceId,
    offlineGrant: create_offline_grant({ employeeNumber: session.employeeNumber, deviceId, issuedAt: generatedAt }),
    actor: {
      employeeNumber: session.employeeNumber,
      name: session.name,
      jobTitle: session.jobTitle,
      roleCodes: session.roleCodes,
      permissions: session.permissions,
    },
    areas: {
      departments: activeDepartments.map((department) => ({ id: department.id, name: department.name })),
      subdepartments: subdepartments
        .filter((item) => item.active)
        .map((item) => ({ id: item.id, departmentId: item.departmentId, name: item.name })),
      defaultDepartmentId: activeDepartments.find((department) => department.name === fieldServiceDepartmentName)?.id ?? null,
    },
    requesterUnit: { value: requesterUnit.value, options: requesterUnit.options },
    tfsEmployees: tfsEmployees.map((employee) => ({
      employeeNumber: employee.employeeNumber,
      name: get_employee_full_name(employee),
      job: employee.jobTitle,
      department: departmentNames.get(employee.departmentId) ?? "TFS",
    })),
    providers,
  };
}
