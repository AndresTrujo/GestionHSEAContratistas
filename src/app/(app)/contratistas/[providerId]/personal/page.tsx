import Link from "next/link";
import { notFound } from "next/navigation";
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
import { DocumentPanel } from "@/components/contratistas/DocumentPanel";
import { EmployeeIdentityFields } from "@/components/contratistas/EmployeeIdentityFields";
import { InactiveBadge, SemaphoreBadge } from "@/components/contratistas/SemaphoreBadge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { DisclosureCard } from "@/components/ui/DisclosureCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { workTypes } from "@/config/documentos_contratista";
import type { ProviderStatus, Semaphore } from "@/domain/contratistas";
import {
  add_provider_employee_action,
  import_provider_employees_action,
  reactivate_provider_employee_action,
} from "@/lib/contratistas/acciones";
import { get_work_type_label } from "@/lib/contratistas/textos";
import { can_manage_provider, can_register_employees, require_provider_access } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_translator } from "@/lib/idioma/idioma";

interface ProviderStaffPageProps {
  params: Promise<{ providerId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const semaphoreFilters: Semaphore[] = ["VERDE", "AMARILLO", "ROJO"];

const providerStatusStyle: Record<ProviderStatus, { className: string }> = {
  ACTIVO: { className: "bg-green-50 text-green-900 ring-brand-green" },
  PENDIENTE_VALIDACION: { className: "bg-yellow-50 text-yellow-900 ring-yellow-400" },
  SUSPENDIDO: { className: "bg-red-50 text-red-800 ring-red-300" },
};

const summaryStyle: Record<"TODOS" | Semaphore, { accent: string }> = {
  TODOS: { accent: "border-t-brand-navy" },
  VERDE: { accent: "border-t-brand-green" },
  AMARILLO: { accent: "border-t-yellow-400" },
  ROJO: { accent: "border-t-red-600" },
};

function read_param(params: Record<string, string | string[] | undefined>, name: string): string {
  const value = params[name];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export default async function ProviderStaffPage({ params, searchParams }: ProviderStaffPageProps) {
  const { providerId: rawProviderId } = await params;
  const providerId = Number(rawProviderId);
  if (!Number.isSafeInteger(providerId)) notFound();
  const session = await require_provider_access(providerId);
  const t = await get_translator();

  const query = await searchParams;
  const search = read_param(query, "q");
  const rawFilter = read_param(query, "semaforo");
  const semaphoreFilter = semaphoreFilters.find((item) => item === rawFilter) ?? null;
  // El personal TFS ve las bajas dentro del listado; el administrador del proveedor, en su propio apartado.
  const isProviderAdmin = session.kind === "USUARIO_PROVEEDOR";
  const showInactive = session.kind === "EMPLEADO" && read_param(query, "bajas") === "1";

  const repositories = get_repositories();
  const provider = await repositories.providers.get_provider(providerId);
  if (!provider) notFound();

  const [allStaff, semaphores, hiddenEmployeeIds] = await Promise.all([
    repositories.providerEmployees.list_employees(providerId, { includeInactive: showInactive || isProviderAdmin }),
    repositories.providerEmployees.list_semaphores(providerId),
    repositories.providerUsers.list_employee_ids_with_inactive_account(providerId),
  ]);
  // Quien tiene su cuenta eliminada (inactiva) deja de aparecer en el listado de personal (salvo en la vista de bajas).
  const hiddenIds = new Set(hiddenEmployeeIds);
  const staff = allStaff.filter((member) => (member.active ? !hiddenIds.has(member.id) : showInactive));
  // Bajas del apartado del proveedor, de la más reciente a la más antigua.
  const deactivatedStaff = isProviderAdmin
    ? allStaff
        .filter((member) => !member.active)
        .sort((a, b) => (b.terminationDate ?? "").localeCompare(a.terminationDate ?? ""))
    : [];
  const semaphoreByEmployee = new Map(
    semaphores.flatMap((item) => (item.subject.kind === "EMPLEADO_PROVEEDOR" ? [[item.subject.providerEmployeeId, item] as const] : [])),
  );
  const canManage = can_manage_provider(session, providerId);
  // Alta de colaboradores (y de sus cuentas): solo Administrador HSEA y administrador del proveedor.
  const canRegister = can_register_employees(session, providerId);

  // Documentos de la empresa (p. ej. comprobante de pago del IMSS): los sube el proveedor y cuentan para todo su personal.
  const providerSubject = { kind: "PROVEEDOR", providerId } as const;
  const providerRequirements = await repositories.documents.list_requirements(providerSubject);
  const providerHistory = await repositories.documents.list_history_by_documents(
    providerRequirements.flatMap((requirement) => (requirement.documentId ? [requirement.documentId] : [])),
  );
  const providerApproved = providerRequirements.filter((item) => item.status === "APROBADO").length;
  const providerAllApproved = providerApproved === providerRequirements.length;

  // Filas con su nombre, semáforo y pendientes; los conteos salen de todo el personal, el listado respeta el filtro.
  const rows = staff.map((member) => {
    const state = semaphoreByEmployee.get(member.id);
    return {
      member,
      name: [member.firstName, member.middleName, member.paternalSurname, member.maternalSurname].filter(Boolean).join(" "),
      semaphore: state?.semaphore ?? null,
      pending: member.active ? (state?.requirements.filter((item) => item.status !== "APROBADO").length ?? 0) : null,
    };
  });
  // Los dados de baja no tienen semáforo ni cuentan en los totales.
  const counts: Record<"TODOS" | Semaphore, number> = {
    TODOS: rows.filter((row) => row.member.active).length,
    VERDE: rows.filter((row) => row.semaphore === "VERDE").length,
    AMARILLO: rows.filter((row) => row.semaphore === "AMARILLO").length,
    ROJO: rows.filter((row) => row.semaphore === "ROJO").length,
  };
  const term = normalize(search);
  const visibleRows = rows.filter(
    (row) =>
      (semaphoreFilter === null || row.semaphore === semaphoreFilter) &&
      (term === "" || normalize(`${row.name} ${row.member.jobTitle}`).includes(term)),
  );
  // Agrupados por estado: primero los activos y, en la vista de bajas, los inactivos aparte.
  const groups = [
    {
      key: "activos",
      title: t("contractors.staff.groupActive"),
      caption: t("contractors.staff.captionActive"),
      rows: visibleRows.filter((row) => row.member.active),
    },
    {
      key: "inactivos",
      title: t("contractors.staff.groupInactive"),
      caption: t("contractors.staff.captionInactive"),
      rows: visibleRows.filter((row) => !row.member.active),
    },
  ].filter((group) => group.rows.length > 0);

  const basePath = `/contratistas/${providerId}/personal`;
  function build_href(filter: Semaphore | null, inactive: boolean = showInactive): string {
    const urlParams = new URLSearchParams();
    if (filter) urlParams.set("semaforo", filter);
    if (search) urlParams.set("q", search);
    if (inactive) urlParams.set("bajas", "1");
    const text = urlParams.toString();
    return text ? `${basePath}?${text}` : basePath;
  }

  const statusStyle = providerStatusStyle[provider.status];

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          ...(session.kind === "EMPLEADO" ? [{ label: t("modules.contratistas.title"), href: "/contratistas" }] : []),
          { label: provider.name },
          { label: t("contractors.common.staff") },
        ]}
      />
      <PageHeader
        title={t("contractors.common.staff")}
        subtitle={provider.name}
        eyebrow={
          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${statusStyle.className}`}>
            {t(`contractors.companyStatus.${provider.status}`)}
          </span>
        }
        actions={
          <Link href={`/contratistas/${providerId}/equipos`} className={secondaryButtonClass}>
            {t("contractors.common.equipment")}
          </Link>
        }
      />

      {provider.status !== "ACTIVO" && (
        <p role="alert" className="mb-6 rounded-xl border border-yellow-500 bg-yellow-50 px-4 py-3 text-sm">
          {provider.status === "PENDIENTE_VALIDACION"
            ? t("contractors.staff.pendingValidation")
            : t("contractors.staff.suspended")}
        </p>
      )}

      {/* Un proveedor extranjero (EIN) puede no tener documentos de empresa que entregar. */}
      {providerRequirements.length > 0 && (
        <DisclosureCard
          title={t("contractors.staff.providerDocsTitle")}
          description={t("contractors.staff.providerDocsDescription")}
          defaultOpen={!providerAllApproved}
          badge={
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${
                providerAllApproved ? "bg-green-50 text-green-900 ring-brand-green" : "bg-yellow-50 text-yellow-900 ring-yellow-400"
              }`}
            >
              {t("contractors.staff.approvedBadge", { approved: providerApproved, total: providerRequirements.length })}
            </span>
          }
        >
          <DocumentPanel
            subject={providerSubject}
            requirements={providerRequirements}
            history={providerHistory}
            canUpload={canManage}
            canDeleteFile={canManage}
            canRevoke={session.kind === "EMPLEADO" && canManage}
            reviewerPermissions={session.kind === "EMPLEADO" ? session.permissions : []}
            returnPath={basePath}
          />
        </DisclosureCard>
      )}

      <section aria-labelledby="titulo-personal" className="mb-6">
        <h2 id="titulo-personal" className="sr-only">
          {t("contractors.staff.listHeading")}
        </h2>

        <ul className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(["TODOS", ...semaphoreFilters] as const).map((key) => {
            const filter = key === "TODOS" ? null : key;
            const active = semaphoreFilter === filter;
            return (
              <li key={key}>
                <Link
                  href={build_href(filter)}
                  aria-current={active ? "true" : undefined}
                  className={`block rounded-xl border border-t-4 bg-white p-4 shadow-sm transition hover:shadow-md ${summaryStyle[key].accent} ${
                    active ? "border-brand-navy ring-2 ring-brand-navy" : "border-neutral-light"
                  }`}
                >
                  <span className="block text-3xl font-bold text-brand-navy">{counts[key]}</span>
                  <span className="text-sm text-neutral-dark">
                    {key === "TODOS" ? t("contractors.common.all") : t(`contractors.semaphore.labels.${key}`)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        <form method="get" action={basePath} className="mb-4 flex flex-wrap items-end gap-3">
          {semaphoreFilter && <input type="hidden" name="semaforo" value={semaphoreFilter} />}
          {showInactive && <input type="hidden" name="bajas" value="1" />}
          <div className="min-w-64 flex-1">
            <label htmlFor="buscar" className={labelClass}>{t("contractors.staff.searchLabel")}</label>
            <input id="buscar" name="q" type="search" defaultValue={search} placeholder={t("contractors.staff.searchPlaceholder")} className={inputClass} />
          </div>
          <button type="submit" className={secondaryButtonClass}>{t("contractors.staff.search")}</button>
          {session.kind === "EMPLEADO" && (
            <Link
              href={build_href(semaphoreFilter, !showInactive)}
              className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-brand-navy underline sm:min-h-10"
            >
              {showInactive ? t("contractors.staff.hideInactive") : t("contractors.staff.showInactive")}
            </Link>
          )}
          {(search || semaphoreFilter || showInactive) && (
            <Link href={basePath} className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-brand-navy underline sm:min-h-10">
              {t("contractors.common.clearFilters")}
            </Link>
          )}
        </form>

        {visibleRows.length === 0 ? (
          <p className={`${cardClass} text-sm text-neutral-dark`}>
            {staff.length === 0 ? t("contractors.staff.empty") : t("contractors.staff.noMatch")}
          </p>
        ) : (
          <>
            {groups.map((group) => (
              <div key={group.key} className="mb-6 last:mb-0">
                {showInactive && (
                  <h3 className="mb-3 text-lg uppercase">
                    {group.title} <span className="text-base text-neutral-dark">({group.rows.length})</span>
                  </h3>
                )}
                {/* Celulares: una tarjeta por colaborador. */}
                <ul className="space-y-3 md:hidden">
                  {group.rows.map(({ member, name, semaphore, pending }) => (
                    <li key={member.id} className="rounded-xl border border-neutral-light bg-white p-4 shadow-sm">
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold">{name}</p>
                          <p className="text-sm text-neutral-dark">{member.jobTitle}</p>
                        </div>
                        {member.active ? <SemaphoreBadge semaphore={semaphore} /> : <InactiveBadge />}
                      </div>
                      <p className="mb-3 text-xs text-neutral-dark">
                        {pending === null
                          ? t("contractors.common.deactivated")
                          : pending === 0
                            ? t("contractors.common.documentsUpToDate")
                            : t("contractors.common.pendingCount", { count: pending })}
                        {member.workTypes.length > 0 && ` · ${member.workTypes.map((code) => get_work_type_label(t, code)).join(", ")}`}
                      </p>
                      <Link href={`${basePath}/${member.id}/documentos`} className={`${secondaryButtonClass} w-full`}>
                        {t("contractors.common.openRecord")}
                      </Link>
                    </li>
                  ))}
                </ul>

                {/* Pantallas medianas y grandes: tabla. */}
                <div className="hidden overflow-x-auto rounded-xl border border-neutral-light bg-white shadow-sm md:block">
                  <table className={tableClass}>
                    <caption className="sr-only">{group.caption}</caption>
                    <thead>
                      <tr>
                        <th scope="col" className={thClass}>{t("contractors.common.worker")}</th>
                        <th scope="col" className={thClass}>{t("contractors.staff.colWorkTypes")}</th>
                        <th scope="col" className={thClass}>{t("contractors.common.semaphore")}</th>
                        <th scope="col" className={thClass}>{t("contractors.common.documents")}</th>
                        <th scope="col" className={thClass}><span className="sr-only">{t("contractors.common.actions")}</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map(({ member, name, semaphore, pending }) => (
                        <tr key={member.id} className="hover:bg-neutral-light/10">
                          <td className={tdClass}>
                            <span className="font-bold">{name}</span>
                            <span className="block text-xs text-neutral-dark">{member.jobTitle}</span>
                          </td>
                          <td className={tdClass}>
                            {member.workTypes.length === 0 ? (
                              <span className="text-neutral-dark">—</span>
                            ) : (
                              <span className="flex flex-wrap gap-1">
                                {member.workTypes.map((code) => (
                                  <span key={code} className="rounded-full bg-neutral-light/40 px-2 py-0.5 text-xs">
                                    {get_work_type_label(t, code)}
                                  </span>
                                ))}
                              </span>
                            )}
                          </td>
                          <td className={tdClass}>{member.active ? <SemaphoreBadge semaphore={semaphore} /> : <InactiveBadge />}</td>
                          <td className={tdClass}>
                            {pending === null ? (
                              "—"
                            ) : pending === 0 ? (
                              <span className="text-brand-green font-bold">{t("contractors.common.upToDate")}</span>
                            ) : (
                              <span>{t("contractors.common.pendingCount", { count: pending })}</span>
                            )}
                          </td>
                          <td className={`${tdClass} text-right`}>
                            <Link href={`${basePath}/${member.id}/documentos`} className={secondaryButtonClass}>
                              {t("contractors.common.openRecord")}
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </>
        )}
      </section>

      {isProviderAdmin && (
        <DisclosureCard
          title={t("contractors.staff.deactivatedTitle")}
          description={t("contractors.staff.deactivatedDescription")}
          badge={
            <span className="rounded-full bg-neutral-light/40 px-2.5 py-0.5 text-xs font-bold">{deactivatedStaff.length}</span>
          }
        >
          {deactivatedStaff.length === 0 ? (
            <p className="text-sm text-neutral-dark">{t("contractors.staff.deactivatedEmpty")}</p>
          ) : (
            <ul className="divide-y divide-neutral-light">
              {deactivatedStaff.map((member) => {
                const name = [member.firstName, member.middleName, member.paternalSurname, member.maternalSurname].filter(Boolean).join(" ");
                return (
                  <li key={member.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-2">
                    <div>
                      <p className="font-bold">{name}</p>
                      <p className="text-sm text-neutral-dark">{member.jobTitle}</p>
                      {member.terminationDate && (
                        <p className="text-xs text-neutral-dark">
                          {t("contractors.staff.deactivatedOn", { date: member.terminationDate })}
                        </p>
                      )}
                    </div>
                    {hiddenIds.has(member.id) ? (
                      <p className="text-sm text-neutral-dark">{t("contractors.staff.inactiveAccountRemoved")}</p>
                    ) : (
                      <AdminForm
                        action={reactivate_provider_employee_action}
                        submitLabel={t("contractors.employee.reactivate")}
                        variant="secondary"
                      >
                        <input type="hidden" name="providerId" value={providerId} />
                        <input type="hidden" name="employeeId" value={member.id} />
                        <input
                          name="reason"
                          aria-label={t("contractors.staff.reactivateReason", { name })}
                          placeholder={t("contractors.common.reasonRequired")}
                          required
                          className={inputClass}
                        />
                      </AdminForm>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </DisclosureCard>
      )}

      {canRegister && (
        <>
          <DisclosureCard
            title={t("contractors.staff.addTitle")}
            description={t("contractors.staff.addDescription")}
          >
            <AdminForm action={add_provider_employee_action} submitLabel={t("contractors.staff.addTitle")} className="space-y-5">
              <input type="hidden" name="providerId" value={providerId} />
              <fieldset className="grid gap-3 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t("contractors.staff.personalData")}</legend>
                <div>
                  <label htmlFor="firstName" className={labelClass}>{t("contractors.staff.firstName")}</label>
                  <input id="firstName" name="firstName" required className={inputClass} />
                </div>
                <div>
                  <label htmlFor="middleName" className={labelClass}>{t("contractors.staff.middleName")}</label>
                  <input id="middleName" name="middleName" className={inputClass} />
                </div>
                <div>
                  <label htmlFor="paternalSurname" className={labelClass}>{t("contractors.staff.paternalSurname")}</label>
                  <input id="paternalSurname" name="paternalSurname" required className={inputClass} />
                </div>
                <div>
                  <label htmlFor="maternalSurname" className={labelClass}>{t("contractors.staff.maternalSurname")}</label>
                  <input id="maternalSurname" name="maternalSurname" className={inputClass} />
                </div>
              </fieldset>
              <fieldset className="grid gap-3 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t("contractors.common.identification")}</legend>
                <EmployeeIdentityFields />
              </fieldset>
              <fieldset className="space-y-3">
                <legend className="mb-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t("contractors.staff.jobAndWork")}</legend>
                <div>
                  <label htmlFor="jobTitle" className={labelClass}>{t("contractors.staff.jobTitle")}</label>
                  <input id="jobTitle" name="jobTitle" required className={inputClass} />
                </div>
                <div>
                  <p className={labelClass}>{t("contractors.staff.workTypesLabel")}</p>
                  <div className="flex flex-wrap gap-3 text-sm">
                    {workTypes.map((type) => (
                      <label key={type.code} className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 sm:min-h-10">
                        <input type="checkbox" name="workTypes" value={type.code} />
                        {t(`contractors.workTypes.${type.code}`)}
                      </label>
                    ))}
                  </div>
                </div>
              </fieldset>
            </AdminForm>
          </DisclosureCard>

          <DisclosureCard
            title={t("contractors.staff.importTitle")}
            description={t("contractors.staff.importDescription")}
          >
            <p className="mb-3 text-sm text-neutral-dark">
              {t.rich("contractors.staff.importHelp", {
                code: (chunks) => <code className="rounded bg-neutral-light/40 px-1">{chunks}</code>,
              })}
            </p>
            <AdminForm action={import_provider_employees_action} submitLabel={t("contractors.staff.importSubmit")}>
              <input type="hidden" name="providerId" value={providerId} />
              <label htmlFor="file" className={labelClass}>{t("contractors.staff.csvFile")}</label>
              <input id="file" name="file" type="file" accept=".csv,text/csv" required className={inputClass} />
            </AdminForm>
          </DisclosureCard>
        </>
      )}
    </>
  );
}
