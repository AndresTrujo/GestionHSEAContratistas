import { notFound } from "next/navigation";
import { AdminForm } from "@/components/administracion/AdminForm";
import {
  cardClass,
  inputClass,
  labelClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/administracion/estilos";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type BadgeTone } from "@/components/ui/StatusBadge";
import type { RoleAssignment } from "@/domain/acceso";
import {
  activate_pin_action,
  assign_role_action,
  revoke_pin_action,
  revoke_role_action,
} from "@/lib/administracion/acciones";
import { describe_area, format_date, get_role_name, roleScopes } from "@/lib/administracion/etiquetas";
import { require_employee_permission } from "@/lib/auth/guardas";
import { get_employee_full_name, get_today_mx } from "@/lib/data/identidad";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { pinLength, requireSigningPin } from "@/config/seguridad";
import { get_translator } from "@/lib/idioma/idioma";

interface EmployeeRolesPageProps {
  params: Promise<{ employeeNumber: string }>;
}

type AssignmentStatus = "revoked" | "expired" | "future" | "current";

function get_assignment_status(assignment: RoleAssignment, today: string): AssignmentStatus {
  if (assignment.revokedAt) return "revoked";
  if (assignment.validUntil !== null && assignment.validUntil < today) return "expired";
  if (assignment.validFrom > today) return "future";
  return "current";
}

const statusTones: Record<AssignmentStatus, BadgeTone> = {
  current: "success",
  future: "info",
  expired: "warning",
  revoked: "danger",
};

export default async function EmployeeRolesPage({ params }: EmployeeRolesPageProps) {
  await require_employee_permission("roles:administrar");
  const t = await get_translator();
  const { employeeNumber } = await params;
  const repositories = get_repositories();

  const employee = await repositories.employees.find_by_number(employeeNumber);
  if (!employee) notFound();

  const [assignments, roles, lines, departments, subdepartments, credential] = await Promise.all([
    repositories.access.list_assignments_by_employee(employeeNumber),
    repositories.access.list_roles(),
    repositories.organization.list_lines(),
    repositories.organization.list_departments(),
    repositories.organization.list_subdepartments(),
    requireSigningPin ? repositories.credentials.get_credential({ kind: "EMPLEADO", employeeNumber }) : Promise.resolve(null),
  ]);
  const catalog = { lines, departments, subdepartments };
  const today = get_today_mx();
  const returnPath = `/administracion/roles/${employeeNumber}`;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("admin.title"), href: "/administracion" },
          { label: t("admin.roles.breadcrumb"), href: "/administracion/roles" },
          { label: t("common.employeeDetail", { employeeNumber }) },
        ]}
      />
      <PageHeader
        title={get_employee_full_name(employee)}
        eyebrow={!employee.active ? <StatusBadge tone="danger">{t("admin.common.inactive")}</StatusBadge> : undefined}
        subtitle={`${t("common.employeeDetail", { employeeNumber: employee.employeeNumber })} · ${employee.jobTitle}`}
      />

      <section className={cardClass}>
        <h2 className="mb-3 text-xl uppercase">{t("admin.employeeRoles.assignedTitle")}</h2>
        {assignments.length === 0 ? (
          <p className="text-sm text-neutral-dark">{t("admin.employeeRoles.none")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={`${tableClass} min-w-[52rem]`}>
              <thead>
                <tr>
                  <th className={thClass}>{t("admin.common.role")}</th>
                  <th className={thClass}>{t("admin.common.scope")}</th>
                  <th className={thClass}>{t("admin.employeeRoles.validity")}</th>
                  <th className={thClass}>{t("admin.common.status")}</th>
                  <th className={thClass}>{t("admin.employeeRoles.reasonGrantedBy")}</th>
                  <th className={thClass}>
                    <span className="sr-only">{t("admin.common.actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {assignments.map((assignment) => {
                  const status = get_assignment_status(assignment, today);
                  return (
                    <tr key={assignment.id}>
                      <td className={tdClass}>
                        {get_role_name(assignment.roleCode, roles.find((r) => r.id === assignment.roleId)?.name ?? assignment.roleCode, t)}
                      </td>
                      <td className={tdClass}>
                        {assignment.scope === "GLOBAL" ? t("admin.scopes.GLOBAL") : describe_area(assignment, catalog, t)}
                      </td>
                      <td className={tdClass}>
                        {format_date(assignment.validFrom)} – {assignment.validUntil ? format_date(assignment.validUntil) : t("admin.employeeRoles.noEnd")}
                      </td>
                      <td className={tdClass}>
                        <StatusBadge tone={statusTones[status]}>{t(`admin.employeeRoles.status.${status}`)}</StatusBadge>
                        {assignment.revokedAt && <span className="mt-1 block text-xs text-neutral-dark">{format_date(assignment.revokedAt)}</span>}
                      </td>
                      <td className={tdClass}>
                        {assignment.reason ?? "—"}
                        <span className="block text-xs text-neutral-dark">{t("admin.employeeRoles.grantedBy", { employeeNumber: assignment.grantedByEmployeeNumber })}</span>
                      </td>
                      <td className={`${tdClass} min-w-64`}>
                        {!assignment.revokedAt && (
                          <AdminForm action={revoke_role_action} submitLabel={t("admin.employeeRoles.revoke")} variant="danger">
                            <input type="hidden" name="assignmentId" value={assignment.id} />
                            <input type="hidden" name="employeeNumber" value={employeeNumber} />
                            <input name="reason" placeholder={t("admin.common.reasonRequired")} required className={inputClass} />
                          </AdminForm>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="mb-3 text-xl uppercase">{t("admin.employeeRoles.assignTitle")}</h2>
        <AdminForm action={assign_role_action} submitLabel={t("admin.employeeRoles.assignSubmit")} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="employeeNumber" value={employeeNumber} />
          <div>
            <label htmlFor="roleCode" className={labelClass}>{t("admin.common.role")}</label>
            <select id="roleCode" name="roleCode" required className={inputClass}>
              {roles.filter((role) => role.active).map((role) => (
                <option key={role.id} value={role.code}>{get_role_name(role.code, role.name, t)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="scope" className={labelClass}>{t("admin.common.scope")}</label>
            <select id="scope" name="scope" required className={inputClass} defaultValue="GLOBAL">
              {roleScopes.map((value) => (
                <option key={value} value={value}>{t(`admin.scopes.${value}`)}</option>
              ))}
            </select>
          </div>
          <p className="rounded-lg bg-brand-cyan/15 px-3 py-2 text-xs text-brand-navy sm:col-span-2">
            {t("admin.employeeRoles.areaHint")}
          </p>
          <div>
            <label htmlFor="commandLineId" className={labelClass}>{t("admin.common.commandLine")}</label>
            <select id="commandLineId" name="commandLineId" className={inputClass} defaultValue="">
              <option value="">—</option>
              {lines.map((line) => <option key={line.id} value={line.id}>{line.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="departmentId" className={labelClass}>{t("admin.common.department")}</label>
            <select id="departmentId" name="departmentId" className={inputClass} defaultValue="">
              <option value="">—</option>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="subdepartmentId" className={labelClass}>{t("admin.common.subdepartment")}</label>
            <select id="subdepartmentId" name="subdepartmentId" className={inputClass} defaultValue="">
              <option value="">—</option>
              {subdepartments.map((subdepartment) => (
                <option key={subdepartment.id} value={subdepartment.id}>
                  {subdepartment.name} ({departments.find((d) => d.id === subdepartment.departmentId)?.name})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="validFrom" className={labelClass}>{t("admin.common.validFromOptional")}</label>
            <input id="validFrom" name="validFrom" type="date" className={inputClass} />
          </div>
          <div>
            <label htmlFor="validUntil" className={labelClass}>{t("admin.employeeRoles.validUntilOptional")}</label>
            <input id="validUntil" name="validUntil" type="date" className={inputClass} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="reason" className={labelClass}>{t("admin.common.reasonRequired")}</label>
            <input id="reason" name="reason" required className={inputClass} placeholder={t("admin.employeeRoles.reasonPlaceholder")} />
          </div>
        </AdminForm>
      </section>

      {requireSigningPin && (
      <section className={cardClass}>
        <h2 className="mb-1 text-xl uppercase">{t("admin.employeeRoles.pinTitle")}</h2>
        <p className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          {t("admin.employeeRoles.pinStatus")}
          {!credential ? (
            <StatusBadge tone="danger">{t("admin.employeeRoles.pinNone")}</StatusBadge>
          ) : credential.status === "BLOQUEADA" ? (
            <StatusBadge tone="warning">{t("admin.employeeRoles.pinLocked", { date: format_date(credential.lockedUntil) })}</StatusBadge>
          ) : (
            <StatusBadge tone="success">{t("admin.employeeRoles.pinActive")}</StatusBadge>
          )}
          {credential && (
            <span className="text-neutral-dark">{t("admin.employeeRoles.pinActivated", { date: format_date(credential.createdAt), employeeNumber: credential.activatedByEmployeeNumber })}</span>
          )}
        </p>

        <AdminForm action={activate_pin_action} submitLabel={credential ? t("admin.common.resetPin") : t("admin.common.activatePin")} className="mb-4 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="kind" value="EMPLEADO" />
          <input type="hidden" name="subject" value={employeeNumber} />
          <input type="hidden" name="returnPath" value={returnPath} />
          <p className="rounded-lg bg-brand-cyan/15 px-3 py-2 text-xs text-brand-navy sm:col-span-2">
            {t("admin.employeeRoles.pinHint", { digits: pinLength })}
          </p>
          <div>
            <label htmlFor="pin" className={labelClass}>{t("admin.common.pin")}</label>
            <input id="pin" name="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={pinLength} required className={inputClass} />
          </div>
          <div>
            <label htmlFor="confirmPin" className={labelClass}>{t("admin.common.confirmPin")}</label>
            <input id="confirmPin" name="confirmPin" type="password" inputMode="numeric" autoComplete="off" maxLength={pinLength} required className={inputClass} />
          </div>
        </AdminForm>

        {credential && (
          <AdminForm action={revoke_pin_action} submitLabel={t("admin.common.revokePin")} variant="danger">
            <input type="hidden" name="kind" value="EMPLEADO" />
            <input type="hidden" name="subject" value={employeeNumber} />
            <input type="hidden" name="returnPath" value={returnPath} />
            <input name="reason" placeholder={t("admin.common.reasonRequired")} required className={inputClass} />
          </AdminForm>
        )}
      </section>
      )}
    </>
  );
}
