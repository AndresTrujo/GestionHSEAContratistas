import Link from "next/link";
import { AdminForm } from "@/components/administracion/AdminForm";
import {
  cardClass,
  inputClass,
  labelClass,
  secondaryButtonClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/administracion/estilos";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { DisclosureCard } from "@/components/ui/DisclosureCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { AreaAssignment } from "@/domain/organizacion";
import {
  assign_area_role_action,
  create_subdepartment_action,
  end_area_role_action,
} from "@/lib/administracion/acciones";
import { format_date } from "@/lib/administracion/etiquetas";
import { require_employee_permission } from "@/lib/auth/guardas";
import { get_employee_full_name } from "@/lib/data/identidad";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_translator } from "@/lib/idioma/idioma";

interface OrganizationPageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function OrganizationPage({ searchParams }: OrganizationPageProps) {
  await require_employee_permission("organizacion:administrar");
  const t = await get_translator();
  const { q = "" } = await searchParams;
  const repositories = get_repositories();

  const [lines, departments, subdepartments, currentPosts, results] = await Promise.all([
    repositories.organization.list_lines(),
    repositories.organization.list_departments(),
    repositories.organization.list_subdepartments(),
    repositories.organization.list_area_roles({ onlyCurrent: true }),
    q.trim() ? repositories.employees.search(q.trim(), { limit: 15 }) : Promise.resolve([]),
  ]);

  // Nombres de quienes ocupan un cargo vigente.
  const holderNumbers = [...new Set(currentPosts.map((post) => post.employeeNumber))];
  const holders = await Promise.all(holderNumbers.map((number) => repositories.employees.find_by_number(number)));
  const holderNames = new Map(
    holders.flatMap((holder) => (holder ? [[holder.employeeNumber, get_employee_full_name(holder)] as const] : [])),
  );

  const get_posts_for = (key: "commandLineId" | "departmentId" | "subdepartmentId", id: number): AreaAssignment[] =>
    currentPosts.filter((post) => post[key] === id);

  const departmentsWithoutManager = departments.filter((department) => get_posts_for("departmentId", department.id).length === 0);
  const subdepartmentsWithoutManager = subdepartments.filter(
    (subdepartment) => get_posts_for("subdepartmentId", subdepartment.id).length === 0,
  );

  function PostList({ posts, emptyText }: { posts: AreaAssignment[]; emptyText: string }) {
    if (posts.length === 0) return <StatusBadge tone="danger">{emptyText}</StatusBadge>;
    return (
      <ul className="space-y-2">
        {posts.map((post) => (
          <li key={post.id}>
            <span className="font-bold">{holderNames.get(post.employeeNumber) ?? post.employeeNumber}</span>
            <span className="text-xs text-neutral-dark">{t("admin.organization.since", { employeeNumber: post.employeeNumber, date: format_date(post.validFrom) })}</span>
            <details className="mt-1">
              <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-xs font-bold text-red-700 underline hover:bg-red-50 focus-visible:outline-brand-navy sm:min-h-10">
                {t("admin.organization.endPost")}
              </summary>
              <AdminForm action={end_area_role_action} submitLabel={t("admin.organization.endPost")} variant="danger" className="mt-2">
                <input type="hidden" name="assignmentId" value={post.id} />
                <input name="reason" placeholder={t("admin.common.reasonRequired")} required className={inputClass} />
              </AdminForm>
            </details>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("admin.title"), href: "/administracion" },
          { label: t("admin.organization.breadcrumb") },
        ]}
      />
      <PageHeader
        title={t("admin.organization.title")}
        subtitle={t("admin.organization.subtitle")}
        actions={
          <Link href="/administracion/roles" className={secondaryButtonClass}>
            {t("admin.organization.rolesLink")}
          </Link>
        }
      />

      {(departmentsWithoutManager.length > 0 || subdepartmentsWithoutManager.length > 0) && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <span aria-hidden="true" className="text-lg font-bold leading-none">✕</span>
          <p>
            {t("admin.organization.missingManagers", {
              departments: departmentsWithoutManager.length,
              subdepartments: subdepartmentsWithoutManager.length,
            })}
          </p>
        </div>
      )}

      <DisclosureCard
        title={t("admin.organization.assignTitle")}
        description={t("admin.organization.assignDescription")}
        defaultOpen={q.trim() !== ""}
      >
        <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1">
            <label htmlFor="q" className={labelClass}>{t("admin.organization.searchLabel")}</label>
            <input id="q" name="q" defaultValue={q} className={inputClass} />
          </div>
          <button type="submit" className={secondaryButtonClass}>{t("admin.common.search")}</button>
        </form>
        {results.length > 0 && (
          <ul className="mb-4 divide-y divide-neutral-light rounded-lg border border-neutral-light text-sm">
            {results.map((employee) => (
              <li key={employee.employeeNumber} className="px-3 py-2">
                <strong>{employee.employeeNumber}</strong> · {get_employee_full_name(employee)} · {employee.jobTitle}
              </li>
            ))}
          </ul>
        )}

        <AdminForm action={assign_area_role_action} submitLabel={t("admin.organization.assignSubmit")} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="employeeNumber" className={labelClass}>{t("admin.organization.employeeNumber")}</label>
            <input id="employeeNumber" name="employeeNumber" inputMode="numeric" required className={inputClass} />
          </div>
          <div>
            <label htmlFor="position" className={labelClass}>{t("admin.organization.position")}</label>
            <select id="position" name="position" className={inputClass} defaultValue="ENCARGADO">
              <option value="ENCARGADO">{t("admin.organization.positionManager")}</option>
              <option value="GERENTE">{t("admin.organization.positionDirector")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="level" className={labelClass}>{t("admin.organization.level")}</label>
            <select id="level" name="level" className={inputClass} defaultValue="DEPARTAMENTO">
              <option value="LINEA_MANDO">{t("admin.scopes.LINEA_MANDO")}</option>
              <option value="DEPARTAMENTO">{t("admin.scopes.DEPARTAMENTO")}</option>
              <option value="SUBDEPARTAMENTO">{t("admin.scopes.SUBDEPARTAMENTO")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="validFrom" className={labelClass}>{t("admin.common.validFromOptional")}</label>
            <input id="validFrom" name="validFrom" type="date" className={inputClass} />
          </div>
          <p className="text-xs text-neutral-dark sm:col-span-2">{t("admin.organization.levelHint")}</p>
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
            <label htmlFor="reason" className={labelClass}>{t("admin.common.reasonOptional")}</label>
            <input id="reason" name="reason" className={inputClass} />
          </div>
        </AdminForm>
      </DisclosureCard>

      <DisclosureCard title={t("admin.organization.newSubdepartmentTitle")} description={t("admin.organization.newSubdepartmentDescription")}>
        <AdminForm action={create_subdepartment_action} submitLabel={t("admin.organization.newSubdepartmentSubmit")} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="newSubdepartmentDepartment" className={labelClass}>{t("admin.common.department")}</label>
            <select id="newSubdepartmentDepartment" name="departmentId" required className={inputClass} defaultValue="">
              <option value="" disabled>{t("admin.common.choose")}</option>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="name" className={labelClass}>{t("admin.organization.name")}</label>
            <input id="name" name="name" required className={inputClass} />
          </div>
        </AdminForm>
      </DisclosureCard>

      {lines.map((line) => {
        const lineDepartments = departments.filter((department) => department.commandLineId === line.id);
        return (
          <section key={line.id} className={cardClass}>
            <h2 className="text-2xl uppercase">{line.name}</h2>
            <p className="mb-3 text-sm">
              <span className="font-bold text-brand-navy">{t("admin.organization.director")}</span>
              <PostList posts={get_posts_for("commandLineId", line.id)} emptyText={t("admin.organization.noDirector")} />
            </p>
            <div className="overflow-x-auto">
              <table className={tableClass}>
                <thead>
                  <tr>
                    <th className={thClass}>{t("admin.organization.areaColumn")}</th>
                    <th className={thClass}>{t("admin.organization.managersColumn")}</th>
                  </tr>
                </thead>
                <tbody>
                  {lineDepartments.map((department) => (
                    <FragmentRows
                      key={department.id}
                      name={department.name}
                      posts={<PostList posts={get_posts_for("departmentId", department.id)} emptyText={t("admin.organization.noManager")} />}
                      sub_rows={subdepartments
                        .filter((subdepartment) => subdepartment.departmentId === department.id)
                        .map((subdepartment) => ({
                          id: subdepartment.id,
                          name: subdepartment.name,
                          posts: <PostList posts={get_posts_for("subdepartmentId", subdepartment.id)} emptyText={t("admin.organization.noOwnManager")} />,
                        }))}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      <p className="text-sm text-neutral-dark">
        {t.rich("admin.organization.rolesFooter", {
          link: (chunks) => (
            <Link
              href="/administracion/roles"
              className="inline-flex min-h-11 items-center font-bold text-brand-navy underline focus-visible:outline-brand-navy sm:min-h-10"
            >
              {chunks}
            </Link>
          ),
        })}
      </p>
    </>
  );
}

/** Fila de un departamento con sus subdepartamentos debajo. */
function FragmentRows({
  name,
  posts,
  sub_rows,
}: {
  name: string;
  posts: React.ReactNode;
  sub_rows: { id: number; name: string; posts: React.ReactNode }[];
}) {
  return (
    <>
      <tr>
        <td className={`${tdClass} font-bold`}>{name}</td>
        <td className={tdClass}>{posts}</td>
      </tr>
      {sub_rows.map((child) => (
        <tr key={child.id}>
          <td className={`${tdClass} pl-6 text-neutral-dark`}>↳ {child.name}</td>
          <td className={tdClass}>{child.posts}</td>
        </tr>
      ))}
    </>
  );
}
