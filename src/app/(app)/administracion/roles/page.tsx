import Link from "next/link";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { DisclosureCard } from "@/components/ui/DisclosureCard";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  cardClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/administracion/estilos";
import { require_employee_permission } from "@/lib/auth/guardas";
import { get_employee_full_name } from "@/lib/data/identidad";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_role_name } from "@/lib/administracion/etiquetas";
import { get_translator } from "@/lib/idioma/idioma";

interface RolesPageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function RolesPage({ searchParams }: RolesPageProps) {
  await require_employee_permission("roles:administrar");
  const t = await get_translator();
  const { q = "" } = await searchParams;
  const repositories = get_repositories();
  const [roles, results] = await Promise.all([
    repositories.access.list_roles(),
    q.trim() ? repositories.employees.search(q.trim(), { limit: 25 }) : Promise.resolve([]),
  ]);

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("admin.title"), href: "/administracion" },
          { label: t("admin.roles.breadcrumb") },
        ]}
      />
      <PageHeader
        title={t("admin.roles.title")}
        actions={
          <Link href="/administracion/roles/sugerencias" className={secondaryButtonClass}>
            {t("admin.roles.suggestionsLink")}
          </Link>
        }
      />

      <section className={cardClass}>
        <h2 className="mb-3 text-xl uppercase">{t("admin.roles.searchTitle")}</h2>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1">
            <label htmlFor="q" className={labelClass}>
              {t("admin.roles.searchLabel")}
            </label>
            <input id="q" name="q" defaultValue={q} className={inputClass} autoFocus />
          </div>
          <button type="submit" className={primaryButtonClass}>
            {t("admin.common.search")}
          </button>
        </form>

        {q.trim() && (
          <div className="mt-4 overflow-x-auto">
            {results.length === 0 ? (
              <p className="rounded-lg bg-neutral-light/30 px-3 py-2 text-sm text-neutral-dark">
                {t("admin.roles.noResults")}
              </p>
            ) : (
              <table className={`${tableClass} min-w-[32rem]`}>
                <caption className="sr-only">{t("admin.roles.resultsCaption")}</caption>
                <thead>
                  <tr>
                    <th className={thClass}>{t("admin.roles.number")}</th>
                    <th className={thClass}>{t("admin.roles.name")}</th>
                    <th className={thClass}>{t("admin.roles.jobTitle")}</th>
                    <th className={thClass}>
                      <span className="sr-only">{t("admin.common.actions")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((employee) => (
                    <tr key={employee.employeeNumber}>
                      <td className={tdClass}>{employee.employeeNumber}</td>
                      <td className={tdClass}>{get_employee_full_name(employee)}</td>
                      <td className={tdClass}>{employee.jobTitle}</td>
                      <td className={tdClass}>
                        <Link
                          href={`/administracion/roles/${employee.employeeNumber}`}
                          className={secondaryButtonClass}
                          aria-label={t("admin.roles.rolesOf", { name: get_employee_full_name(employee) })}
                        >
                          {t("admin.roles.rolesButton")}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </section>

      {/* Referencia secundaria: abierta solo cuando no hay una búsqueda en curso. */}
      <DisclosureCard
        title={t("admin.roles.systemTitle")}
        description={t("admin.roles.systemDescription")}
        badge={<span className="text-sm font-bold text-brand-navy">{t("admin.roles.roleCount", { count: roles.length })}</span>}
        defaultOpen={!q.trim()}
      >
        <div className="overflow-x-auto">
          <table className={`${tableClass} min-w-[32rem]`}>
            <thead>
              <tr>
                <th className={thClass}>{t("admin.common.role")}</th>
                <th className={thClass}>{t("admin.roles.permissions")}</th>
              </tr>
            </thead>
            <tbody>
              {roles.map((role) => (
                <tr key={role.id}>
                  <td className={tdClass}>
                    <span className="font-bold">{get_role_name(role.code, role.name, t)}</span>
                    <span className="block text-xs text-neutral-dark">{role.code}</span>
                  </td>
                  <td className={tdClass}>
                    <ul className="list-inside list-disc text-xs">
                      {role.permissions.map((permission) => (
                        <li key={permission}>{t(`admin.permissions.${permission}`)}</li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DisclosureCard>
    </>
  );
}
