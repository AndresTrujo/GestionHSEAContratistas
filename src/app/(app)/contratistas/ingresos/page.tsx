import Link from "next/link";
import { AdminForm } from "@/components/administracion/AdminForm";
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
import { SemaphoreBadge } from "@/components/contratistas/SemaphoreBadge";
import { format_date_time } from "@/components/permisos/SignatureBox";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { DisclosureCard } from "@/components/ui/DisclosureCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { register_entry_action, register_manual_exit_action } from "@/lib/contratistas/acciones";
import { format_duration, get_overlap_worked_ms, get_week_start_sunday } from "@/lib/contratistas/horas";
import { require_employee_permission } from "@/lib/auth/guardas";
import { get_date_mx, get_start_of_day_mx, get_today_mx } from "@/lib/data/identidad";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_locale, get_translator } from "@/lib/idioma/idioma";

interface EntriesPageProps {
  /** `proveedor`: personal para el ingreso manual; `dentroProveedor` y `orden`: filtro de "Dentro de la planta ahora". */
  searchParams: Promise<{ proveedor?: string; dentroProveedor?: string; orden?: string }>;
}

export default async function EntriesPage({ searchParams }: EntriesPageProps) {
  await require_employee_permission("contratistas:registrar_ingresos");
  const { proveedor, dentroProveedor, orden } = await searchParams;
  const t = await get_translator();
  const locale = await get_locale();
  const providerId = Number(proveedor);
  const repositories = get_repositories();
  const today = get_today_mx();
  const weekStartMs = get_start_of_day_mx(get_week_start_sunday(today));

  const allProviders = await repositories.providers.list_providers();
  const providers = allProviders.filter((provider) => provider.status === "ACTIVO");
  const provider = Number.isSafeInteger(providerId) ? providers.find((item) => item.id === providerId) : undefined;
  const providerNames = new Map(allProviders.map((item) => [item.id, item.name]));

  const [allStaff, semaphores, openEntries, weeklyEntries, hiddenEmployeeIds] = await Promise.all([
    provider ? repositories.providerEmployees.list_employees(provider.id) : Promise.resolve([]),
    provider ? repositories.providerEmployees.list_semaphore_levels([provider.id]) : Promise.resolve([]),
    repositories.entries.list_open_entries(),
    // Solo las estancias que tocan esta semana (incluye las que empezaron antes); lo de hoy sale de aquí mismo.
    repositories.entries.list_history({ activeSince: new Date(weekStartMs).toISOString(), limit: 5000 }),
    provider ? repositories.providerUsers.list_employee_ids_with_inactive_account(provider.id) : Promise.resolve([]),
  ]);
  // Quien tiene su cuenta eliminada (inactiva) no aparece, igual que en el listado de personal.
  const hiddenIds = new Set(hiddenEmployeeIds);
  const staff = allStaff.filter((member) => !hiddenIds.has(member.id));
  const semaphoreByEmployee = new Map(semaphores.map((item) => [item.providerEmployeeId, item.semaphore]));
  const openByEmployee = new Set(openEntries.map((entry) => entry.providerEmployeeId));

  // Nombre y empresa de quienes están dentro de planta: una sola consulta para todos.
  const insideEmployees = new Map(
    (await repositories.providerEmployees.get_employees_by_ids(openEntries.map((entry) => entry.providerEmployeeId))).map(
      (employee) => [employee.id, employee],
    ),
  );
  const insideEntries = openEntries.map((entry) => {
    const employee = insideEmployees.get(entry.providerEmployeeId);
    return {
      entry,
      providerId: employee?.providerId ?? null,
      name: employee
        ? [employee.firstName, employee.middleName, employee.paternalSurname, employee.maternalSurname].filter(Boolean).join(" ")
        : t("contractors.common.workerFallback", { id: entry.providerEmployeeId }),
      company: employee ? (providerNames.get(employee.providerId) ?? "—") : "—",
    };
  });
  insideEntries.sort((first, second) => second.entry.enteredAt.localeCompare(first.entry.enteredAt));

  // Filtro y orden de "Dentro de la planta ahora": solo se ofrecen los proveedores con alguien dentro.
  const insideProviders = [
    ...new Map(
      insideEntries.flatMap(({ providerId: id, company }) => (id === null ? [] : [[id, company] as const])),
    ),
  ].sort((first, second) => first[1].localeCompare(second[1], locale));
  const insideProviderId = Number(dentroProveedor);
  const insideProviderFilter = insideProviders.some(([id]) => id === insideProviderId) ? insideProviderId : null;
  const sortByProvider = orden === "proveedor";
  const visibleInsideEntries = insideEntries.filter(
    (item) => insideProviderFilter === null || item.providerId === insideProviderFilter,
  );
  if (sortByProvider) {
    // Orden estable: dentro de cada proveedor se conserva la entrada más reciente primero.
    visibleInsideEntries.sort((first, second) => first.company.localeCompare(second.company, locale));
  }

  const todayEntries = weeklyEntries.filter((entry) => get_date_mx(entry.enteredAt) === today);
  const allowedToday = todayEntries.filter((entry) => entry.result === "PERMITIDO").length;
  const deniedToday = todayEntries.filter((entry) => entry.result === "DENEGADO").length;
  const nowMs = new Date().getTime();
  const weeklyStats = new Map<number, { workedMs: number; visits: number }>();
  for (const entry of weeklyEntries) {
    if (entry.result !== "PERMITIDO") continue;
    const stats = weeklyStats.get(entry.providerEmployeeId) ?? { workedMs: 0, visits: 0 };
    const enteredAtMs = new Date(entry.enteredAt).getTime();
    if (enteredAtMs >= weekStartMs && enteredAtMs <= nowMs) stats.visits += 1;
    stats.workedMs += get_overlap_worked_ms(entry, weekStartMs, nowMs) ?? 0;
    weeklyStats.set(entry.providerEmployeeId, stats);
  }

  const summary = [
    { label: t("contractors.entries.insideNow"), value: openEntries.length, accent: "border-t-brand-navy" },
    { label: t("contractors.entries.allowedToday"), value: allowedToday, accent: "border-t-brand-green" },
    { label: t("contractors.entries.deniedToday"), value: deniedToday, accent: "border-t-red-600" },
  ];

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("modules.contratistas.title"), href: "/contratistas" },
          { label: t("contractors.common.plantEntries") },
        ]}
      />
      <PageHeader
        title={t("contractors.common.plantEntries")}
        subtitle={t("contractors.entries.subtitle")}
        actions={
          <>
            <Link href="/contratistas/ingresos/escanear" className={primaryButtonClass}>
              {t("contractors.common.scanQr")}
            </Link>
            <Link href="/contratistas/ingresos/historial" className={secondaryButtonClass}>
              {t("contractors.common.historyAndHours")}
            </Link>
          </>
        }
      />

      <ul className="mb-6 grid gap-3 sm:grid-cols-3">
        {summary.map((item) => (
          <li key={item.label} className={`rounded-xl border border-t-4 border-neutral-light bg-white p-4 shadow-sm ${item.accent}`}>
            <span className="block text-3xl font-bold text-brand-navy">{item.value}</span>
            <span className="text-sm text-neutral-dark">{item.label}</span>
          </li>
        ))}
      </ul>

      <section className={cardClass} aria-labelledby="titulo-dentro">
        <h2 id="titulo-dentro" className="mb-1 text-2xl uppercase">{t("contractors.entries.insideNow")}</h2>
        <p className="mb-4 text-sm text-neutral-dark">{t("contractors.entries.insideHelp")}</p>
        {insideEntries.length > 0 && (
          <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
            {provider && <input type="hidden" name="proveedor" value={provider.id} />}
            <div className="min-w-56 flex-1">
              <label htmlFor="dentroProveedor" className={labelClass}>{t("contractors.common.provider")}</label>
              <select id="dentroProveedor" name="dentroProveedor" defaultValue={insideProviderFilter ?? ""} className={inputClass}>
                <option value="">{t("contractors.entries.insideAllProviders")}</option>
                {insideProviders.map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </select>
            </div>
            <div className="min-w-56 flex-1">
              <label htmlFor="orden" className={labelClass}>{t("contractors.entries.insideSortBy")}</label>
              <select id="orden" name="orden" defaultValue={sortByProvider ? "proveedor" : ""} className={inputClass}>
                <option value="">{t("contractors.entries.insideSortRecent")}</option>
                <option value="proveedor">{t("contractors.entries.insideSortProvider")}</option>
              </select>
            </div>
            <button type="submit" className={secondaryButtonClass}>{t("contractors.common.filter")}</button>
            {(insideProviderFilter !== null || sortByProvider) && (
              <Link href={provider ? `/contratistas/ingresos?proveedor=${provider.id}` : "/contratistas/ingresos"} className={secondaryButtonClass}>
                {t("contractors.common.clearFilters")}
              </Link>
            )}
          </form>
        )}
        {visibleInsideEntries.length === 0 ? (
          <p className="rounded-lg bg-neutral-light/20 px-4 py-6 text-center text-sm text-neutral-dark">
            {insideEntries.length === 0 ? t("contractors.entries.nobodyInside") : t("contractors.entries.nobodyInsideProvider")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <caption className="sr-only">{t("contractors.entries.insideCaption")}</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>{t("contractors.common.worker")}</th>
                  <th scope="col" className={thClass}>{t("contractors.entries.colEntered")}</th>
                  <th scope="col" className={thClass}>{t("contractors.entries.colTimeInside")}</th>
                  <th scope="col" className={thClass}>{t("contractors.entries.colWeekTime")}</th>
                  <th scope="col" className={thClass}>{t("contractors.entries.colWeekVisits")}</th>
                  <th scope="col" className={thClass}><span className="sr-only">{t("contractors.common.actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {visibleInsideEntries.map(({ entry, name, company }) => (
                  <tr key={entry.id} className="hover:bg-neutral-light/10">
                    <td className={tdClass}>
                      <span className="font-bold">{name}</span>
                      <span className="block text-xs text-neutral-dark">{company}</span>
                    </td>
                    <td className={tdClass}>{format_date_time(entry.enteredAt, locale)}</td>
                    <td className={tdClass}>{format_duration(Math.max(0, nowMs - new Date(entry.enteredAt).getTime()))}</td>
                    <td className={tdClass}>{format_duration(weeklyStats.get(entry.providerEmployeeId)?.workedMs ?? 0)}</td>
                    <td className={tdClass}>{weeklyStats.get(entry.providerEmployeeId)?.visits ?? 0}</td>
                    <td className={`${tdClass} text-right`}>
                      <Link href={`/contratistas/ingresos/escanear?salida=${entry.id}`} className={secondaryButtonClass}>
                        {t("contractors.entries.registerExitQr")}
                      </Link>
                      <details className="mt-2 text-left">
                        <summary className="cursor-pointer text-right text-xs font-bold text-neutral-dark underline">
                          {t("contractors.entries.manualExit")}
                        </summary>
                        <AdminForm
                          action={register_manual_exit_action}
                          submitLabel={t("contractors.entries.manualExitSubmit")}
                          variant="secondary"
                          className="mt-2 space-y-2"
                        >
                          <input type="hidden" name="entryId" value={entry.id} />
                          <p className="text-xs text-neutral-dark">{t("contractors.entries.manualExitHelp")}</p>
                          <input name="reason" placeholder={t("contractors.common.reasonRequired")} required className={inputClass} />
                        </AdminForm>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <DisclosureCard
        title={t("contractors.entries.manualEntryTitle")}
        description={t("contractors.entries.manualEntryDescription")}
        defaultOpen={Boolean(provider)}
      >
        <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
          {insideProviderFilter !== null && <input type="hidden" name="dentroProveedor" value={insideProviderFilter} />}
          {sortByProvider && <input type="hidden" name="orden" value="proveedor" />}
          <div className="min-w-64 flex-1">
            <label htmlFor="proveedor" className={labelClass}>{t("contractors.common.provider")}</label>
            <select id="proveedor" name="proveedor" defaultValue={provider?.id ?? ""} className={inputClass}>
              <option value="">{t("contractors.entries.choose")}</option>
              {providers.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </div>
          <button type="submit" className={secondaryButtonClass}>{t("contractors.common.viewStaff")}</button>
        </form>

        {provider && (
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <caption className="sr-only">{t("contractors.entries.staffCaption", { provider: provider.name })}</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>{t("contractors.common.worker")}</th>
                  <th scope="col" className={thClass}>{t("contractors.common.semaphore")}</th>
                  <th scope="col" className={thClass}>{t("contractors.entries.colRegistration")}</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((member) => (
                  <tr key={member.id}>
                    <td className={tdClass}>
                      <span className="font-bold">{[member.firstName, member.paternalSurname, member.maternalSurname].filter(Boolean).join(" ")}</span>
                      <span className="block text-xs text-neutral-dark">{member.jobTitle}</span>
                    </td>
                    <td className={tdClass}><SemaphoreBadge semaphore={semaphoreByEmployee.get(member.id) ?? null} /></td>
                    <td className={tdClass}>
                      {openByEmployee.has(member.id) ? (
                        <span className="text-xs font-bold text-brand-green">{t("contractors.entries.alreadyInside")}</span>
                      ) : (
                        <AdminForm action={register_entry_action} submitLabel={t("contractors.entries.registerEntry")} variant="secondary">
                          <input type="hidden" name="providerEmployeeId" value={member.id} />
                          <label className="mb-2 flex min-h-11 items-center gap-2 text-sm sm:min-h-10">
                            <input type="checkbox" name="eppComplete" className="h-5 w-5" /> {t("contractors.entries.eppVerified")}
                          </label>
                          <input name="notes" placeholder={t("contractors.entries.notesOptional")} className={inputClass} />
                        </AdminForm>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DisclosureCard>
    </>
  );
}
