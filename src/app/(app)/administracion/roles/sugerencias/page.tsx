import Link from "next/link";
import { AdminForm } from "@/components/administracion/AdminForm";
import { cardClass, secondaryButtonClass, tableClass, tdClass, thClass } from "@/components/administracion/estilos";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { apply_role_suggestions_action } from "@/lib/administracion/acciones";
import { get_role_name } from "@/lib/administracion/etiquetas";
import { load_role_suggestions } from "@/lib/administracion/sugerencias";
import { require_employee_permission } from "@/lib/auth/guardas";
import { get_employee_full_name } from "@/lib/data/identidad";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_translator } from "@/lib/idioma/idioma";

export default async function RoleSuggestionsPage() {
  await require_employee_permission("roles:administrar");
  const t = await get_translator();
  const repositories = get_repositories();
  const suggestions = load_role_suggestions();

  const [lines, departments, subdepartments] = await Promise.all([
    repositories.organization.list_lines(),
    repositories.organization.list_departments(),
    repositories.organization.list_subdepartments(),
  ]);
  const employeeNumbers = [...new Set(suggestions.map((item) => item.employeeNumber))];
  const [employees, assignments] = await Promise.all([
    Promise.all(employeeNumbers.map((number) => repositories.employees.find_by_number(number))),
    Promise.all(employeeNumbers.map((number) => repositories.access.list_assignments_by_employee(number, { onlyCurrent: true }))),
  ]);
  const employeeByNumber = new Map(employeeNumbers.map((number, index) => [number, employees[index] ?? null]));
  const assignmentsByNumber = new Map(employeeNumbers.map((number, index) => [number, assignments[index] ?? []]));

  function describe_area(area: { commandLineId: number | null; departmentId: number | null; subdepartmentId: number | null }): string {
    if (area.subdepartmentId !== null) {
      const sub = subdepartments.find((item) => item.id === area.subdepartmentId);
      const department = departments.find((item) => item.id === sub?.departmentId);
      return [department?.name, sub?.name].filter(Boolean).join(" / ");
    }
    if (area.departmentId !== null) return departments.find((item) => item.id === area.departmentId)?.name ?? "";
    if (area.commandLineId !== null) return lines.find((item) => item.id === area.commandLineId)?.name ?? "";
    return t("admin.scopes.GLOBAL");
  }

  const rows = suggestions.map((suggestion) => {
    const employee = employeeByNumber.get(suggestion.employeeNumber) ?? null;
    const alreadyAssigned = (assignmentsByNumber.get(suggestion.employeeNumber) ?? []).some(
      (assignment) =>
        assignment.roleCode === suggestion.roleCode &&
        assignment.scope === suggestion.scope &&
        (assignment.commandLineId ?? null) === suggestion.area.commandLineId &&
        (assignment.departmentId ?? null) === suggestion.area.departmentId &&
        (assignment.subdepartmentId ?? null) === suggestion.area.subdepartmentId,
    );
    const status = !employee || !employee.active ? "INACTIVO" : alreadyAssigned ? "ASIGNADA" : "PENDIENTE";
    return { suggestion, employee, status } as const;
  });
  const pendingCount = rows.filter((row) => row.status === "PENDIENTE").length;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("admin.title"), href: "/administracion" },
          { label: t("admin.roles.breadcrumb"), href: "/administracion/roles" },
          { label: t("admin.suggestions.breadcrumb") },
        ]}
      />
      <PageHeader
        title={t("admin.suggestions.title")}
        eyebrow={<StatusBadge tone={pendingCount > 0 ? "warning" : "success"}>{t("admin.suggestions.pending", { count: pendingCount })}</StatusBadge>}
        subtitle={t("admin.suggestions.subtitle")}
        actions={
          <Link href="/administracion/roles" className={secondaryButtonClass}>
            {t("admin.suggestions.back")}
          </Link>
        }
      />

      <section className={cardClass}>
        <AdminForm action={apply_role_suggestions_action} submitLabel={t("admin.suggestions.submit")}>
          <div className="overflow-x-auto">
            <table className={`${tableClass} min-w-[40rem]`}>
              <thead>
                <tr>
                  <th className={thClass}>
                    <span className="sr-only">{t("admin.suggestions.apply")}</span>
                  </th>
                  <th className={thClass}>{t("admin.common.employee")}</th>
                  <th className={thClass}>{t("admin.common.role")}</th>
                  <th className={thClass}>{t("admin.common.scope")}</th>
                  <th className={thClass}>{t("admin.common.status")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ suggestion, employee, status }) => (
                  <tr key={suggestion.key}>
                    <td className={tdClass}>
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-brand-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-navy"
                        name="suggestion"
                        value={suggestion.key}
                        defaultChecked={status === "PENDIENTE"}
                        disabled={status !== "PENDIENTE"}
                        aria-label={t("admin.suggestions.applyAria", { role: suggestion.roleCode, employee: suggestion.employeeNumber })}
                      />
                    </td>
                    <td className={tdClass}>
                      {suggestion.employeeNumber}
                      <span className="block text-xs text-neutral-dark">
                        {employee ? `${get_employee_full_name(employee)} · ${employee.jobTitle}` : t("admin.suggestions.notInOrganization")}
                      </span>
                    </td>
                    <td className={tdClass}>
                      {get_role_name(suggestion.roleCode, suggestion.roleCode, t)}
                      <span className="block text-xs text-neutral-dark">{suggestion.reason}</span>
                    </td>
                    <td className={tdClass}>
                      {t(`admin.suggestions.scopes.${suggestion.scope}`)}
                      <span className="block text-xs text-neutral-dark">{describe_area(suggestion.area)}</span>
                    </td>
                    <td className={tdClass}>
                      {status === "PENDIENTE" && <StatusBadge tone="warning">{t("admin.suggestions.statusPending")}</StatusBadge>}
                      {status === "ASIGNADA" && <StatusBadge tone="success">{t("admin.suggestions.statusAssigned")}</StatusBadge>}
                      {status === "INACTIVO" && <StatusBadge tone="danger">{t("admin.suggestions.statusInactive")}</StatusBadge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AdminForm>
      </section>
    </>
  );
}
