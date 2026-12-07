import Link from "next/link";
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
import { PageHeader } from "@/components/ui/PageHeader";
import { require_employee_permission } from "@/lib/auth/guardas";
import { format_decimal_hours, format_duration, get_worked_ms, summarize_hours, type HoursPeriod } from "@/lib/contratistas/horas";
import { get_date_mx } from "@/lib/data/identidad";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_locale, get_translator } from "@/lib/idioma/idioma";

interface HistoryPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Tope de registros leídos; el acumulado se calcula sobre todos ellos. */
const maxEntries = 5000;
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

function read_param(params: Record<string, string | string[] | undefined>, name: string): string {
  const value = params[name];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export default async function EntryHistoryPage({ searchParams }: HistoryPageProps) {
  await require_employee_permission("contratistas:registrar_ingresos");
  const params = await searchParams;
  const t = await get_translator();
  const locale = await get_locale();
  const intlLocale = locale === "en" ? "en-US" : "es-MX";
  const providerParam = Number(read_param(params, "proveedor"));
  const from = isoDatePattern.test(read_param(params, "desde")) ? read_param(params, "desde") : "";
  const to = isoDatePattern.test(read_param(params, "hasta")) ? read_param(params, "hasta") : "";
  const period: HoursPeriod = read_param(params, "periodo") === "mes" ? "mes" : "semana";

  const repositories = get_repositories();
  const providerId = Number.isSafeInteger(providerParam) && providerParam > 0 ? providerParam : undefined;

  // Independientes entre sí: en paralelo para no sumar ida y vuelta a la BD.
  const [providers, entries] = await Promise.all([
    repositories.providers.list_providers(),
    repositories.entries.list_history({
      providerId,
      from: from || undefined,
      to: to || undefined,
      limit: maxEntries,
    }),
  ]);

  // Colaborador (nombre y empresa) de cada registro, en una sola consulta (antes era una por colaborador).
  const providerNames = new Map(providers.map((provider) => [provider.id, provider.name]));
  const employeeIds = [...new Set(entries.map((entry) => entry.providerEmployeeId))];
  const employeesById = new Map(
    (await repositories.providerEmployees.get_employees_by_ids(employeeIds)).map((employee) => [employee.id, employee]),
  );
  const employeeEntries = employeeIds.map((employeeId) => {
    const employee = employeesById.get(employeeId);
    return [
      employeeId,
      {
        name: employee
          ? [employee.firstName, employee.middleName, employee.paternalSurname, employee.maternalSurname].filter(Boolean).join(" ")
          : t("contractors.common.workerFallback", { id: employeeId }),
        company: employee
          ? (providerNames.get(employee.providerId) ?? t("contractors.common.providerFallback", { id: employee.providerId }))
          : "—",
        providerId: employee?.providerId ?? 0,
      },
    ] as const;
  });
  const employeeInfo = new Map<number, { name: string; company: string; providerId: number }>(employeeEntries);
  const get_name = (employeeId: number) => employeeInfo.get(employeeId)?.name ?? "";

  // Horas acumuladas por periodo (del más reciente al más antiguo) y, dentro de cada uno, por colaborador.
  const summaries = summarize_hours(entries, period);
  const periods = [...new Map(summaries.map((item) => [item.periodKey, item.periodLabel])).entries()].sort((first, second) =>
    second[0].localeCompare(first[0]),
  );
  const totalMs = summaries.reduce((sum, item) => sum + item.totalMs, 0);

  /** Etiqueta del periodo en el idioma de la pantalla: la clave es el lunes (AAAA-MM-DD) o el mes (AAAA-MM). */
  function get_period_label(periodKey: string): string {
    if (period === "semana") {
      const [year, month, day] = periodKey.split("-");
      return t("contractors.history.weekOf", { date: `${day}/${month}/${year}` });
    }
    return new Intl.DateTimeFormat(intlLocale, { timeZone: "UTC", month: "long", year: "numeric" }).format(
      new Date(`${periodKey}-01T12:00:00Z`),
    );
  }

  // Agrupación por día (hora de Ciudad de México), proveedor y colaborador.
  // Jerarquía de navegación: día > proveedor > colaborador > registros.
  const byDay = new Map<string, Map<number, Map<number, typeof entries>>>();
  for (const entry of entries) {
    const day = get_date_mx(entry.enteredAt);
    const providerId = employeeInfo.get(entry.providerEmployeeId)?.providerId ?? 0;
    const providersForDay = byDay.get(day) ?? new Map<number, Map<number, typeof entries>>();
    const employeesForProvider = providersForDay.get(providerId) ?? new Map<number, typeof entries>();
    employeesForProvider.set(entry.providerEmployeeId, [...(employeesForProvider.get(entry.providerEmployeeId) ?? []), entry]);
    providersForDay.set(providerId, employeesForProvider);
    byDay.set(day, providersForDay);
  }
  const days = [...byDay.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([day, providerGroups]) => ({
    day,
    providers: [...providerGroups.entries()].map(([providerId, employeeGroups]) => ({
      providerId,
      company:
        providerNames.get(providerId) ??
        (providerId ? t("contractors.common.providerFallback", { id: providerId }) : t("contractors.history.unknownProvider")),
      employees: [...employeeGroups.entries()].map(([employeeId, items]) => ({
        employeeId,
        name: employeeInfo.get(employeeId)?.name ?? t("contractors.common.workerFallback", { id: employeeId }),
        items: items.sort((a, b) => b.enteredAt.localeCompare(a.enteredAt)),
        workedMs: items.reduce((sum, entry) => sum + (get_worked_ms(entry) ?? 0), 0),
      })).sort((a, b) => a.name.localeCompare(b.name, "es")),
    })).sort((a, b) => a.company.localeCompare(b.company, "es")),
  }));

  function build_href(nextPeriod: HoursPeriod): string {
    const urlParams = new URLSearchParams();
    if (providerId) urlParams.set("proveedor", String(providerId));
    if (from) urlParams.set("desde", from);
    if (to) urlParams.set("hasta", to);
    urlParams.set("periodo", nextPeriod);
    return `/contratistas/ingresos/historial?${urlParams.toString()}`;
  }

  const summary = [
    { label: t("contractors.history.records"), value: String(entries.length), accent: "border-t-brand-navy" },
    { label: t("contractors.history.workers"), value: String(employeeIds.length), accent: "border-t-brand-cyan" },
    { label: t("contractors.history.hoursInPlant"), value: format_duration(totalMs), accent: "border-t-brand-green" },
  ];

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("modules.contratistas.title"), href: "/contratistas" },
          { label: t("contractors.common.plantEntries"), href: "/contratistas/ingresos" },
          { label: t("contractors.common.historyAndHours") },
        ]}
      />
      <PageHeader
        title={t("contractors.common.historyAndHours")}
        subtitle={t("contractors.history.subtitle")}
        actions={
          <Link href="/contratistas/ingresos/escanear" className={primaryButtonClass}>
            {t("contractors.common.scanQr")}
          </Link>
        }
      />

      <section className={cardClass} aria-label={t("contractors.history.filters")}>
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input type="hidden" name="periodo" value={period} />
          <div>
            <label htmlFor="proveedor" className={labelClass}>{t("contractors.common.provider")}</label>
            <select id="proveedor" name="proveedor" defaultValue={providerId ?? ""} className={inputClass}>
              <option value="">{t("contractors.common.all")}</option>
              {providers.map((provider) => (
                <option key={provider.id} value={provider.id}>{provider.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="desde" className={labelClass}>{t("contractors.history.from")}</label>
            <input id="desde" name="desde" type="date" defaultValue={from} className={inputClass} />
          </div>
          <div>
            <label htmlFor="hasta" className={labelClass}>{t("contractors.history.to")}</label>
            <input id="hasta" name="hasta" type="date" defaultValue={to} className={inputClass} />
          </div>
          <div className="flex items-end gap-3">
            <button type="submit" className={secondaryButtonClass}>{t("contractors.common.filter")}</button>
            {(providerId || from || to) && (
              <Link href={`/contratistas/ingresos/historial?periodo=${period}`} className="inline-flex min-h-11 items-center text-sm font-bold text-brand-navy underline sm:min-h-10">
                {t("contractors.common.clearFilters")}
              </Link>
            )}
          </div>
        </form>
      </section>

      <ul className="mb-6 grid gap-3 sm:grid-cols-3">
        {summary.map((item) => (
          <li key={item.label} className={`rounded-xl border border-t-4 border-neutral-light bg-white p-4 shadow-sm ${item.accent}`}>
            <span className="block text-3xl font-bold text-brand-navy">{item.value}</span>
            <span className="text-sm text-neutral-dark">{item.label}</span>
          </li>
        ))}
      </ul>

      <section className={cardClass} aria-labelledby="titulo-horas">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="titulo-horas" className="text-2xl uppercase">{t("contractors.history.accumulated")}</h2>
            <p className="text-sm text-neutral-dark">{t("contractors.history.accumulatedHelp")}</p>
          </div>
          <nav aria-label={t("contractors.history.periodNav")} className="flex gap-1 rounded-lg bg-neutral-light/40 p-1">
            {(["semana", "mes"] as const).map((option) => (
              <Link
                key={option}
                href={build_href(option)}
                aria-current={period === option ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-md px-4 text-sm font-bold transition sm:min-h-9 ${
                  period === option ? "bg-white text-brand-navy shadow-sm" : "text-neutral-dark hover:text-brand-navy"
                }`}
              >
                {option === "semana" ? t("contractors.history.weekly") : t("contractors.history.monthly")}
              </Link>
            ))}
          </nav>
        </div>

        {periods.length === 0 ? (
          <p className="rounded-lg bg-neutral-light/20 px-4 py-6 text-center text-sm text-neutral-dark">
            {t("contractors.history.noExits")}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <caption className="sr-only">{t("contractors.history.hoursCaption", { period })}</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>{t("contractors.common.worker")}</th>
                  <th scope="col" className={thClass}>{t("contractors.history.colCompany")}</th>
                  <th scope="col" className={`${thClass} text-right`}>{t("contractors.history.colEntries")}</th>
                  <th scope="col" className={`${thClass} text-right`}>{t("contractors.history.colHours")}</th>
                </tr>
              </thead>
              {periods.map(([periodKey]) => {
                const rows = summaries
                  .filter((item) => item.periodKey === periodKey)
                  .sort((first, second) => get_name(first.employeeId).localeCompare(get_name(second.employeeId), "es"));
                const periodMs = rows.reduce((sum, item) => sum + item.totalMs, 0);
                return (
                  <tbody key={periodKey}>
                    <tr>
                      <th scope="colgroup" colSpan={3} className="bg-neutral-light/30 px-3 py-2 text-left font-bold capitalize">
                        {get_period_label(periodKey)}
                      </th>
                      <td className="bg-neutral-light/30 px-3 py-2 text-right font-bold">{format_duration(periodMs)}</td>
                    </tr>
                    {rows.map((item) => (
                      <tr key={`${periodKey}-${item.employeeId}`} className="hover:bg-neutral-light/10">
                        <td className={tdClass}>{get_name(item.employeeId)}</td>
                        <td className={tdClass}>{employeeInfo.get(item.employeeId)?.company}</td>
                        <td className={`${tdClass} text-right`}>{item.sessions}</td>
                        <td className={`${tdClass} text-right`}>
                          <span className="font-bold">{format_duration(item.totalMs)}</span>
                          <span className="block text-xs text-neutral-dark">{format_decimal_hours(item.totalMs)} h</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                );
              })}
            </table>
          </div>
        )}
      </section>

      <section className={cardClass} aria-labelledby="titulo-registros">
        <h2 id="titulo-registros" className="mb-1 text-2xl uppercase">{t("contractors.history.recordsTitle")}</h2>
        <p className="mb-4 text-sm text-neutral-dark">{t("contractors.history.recordsHelp", { max: maxEntries })}</p>
        {days.length === 0 ? (
          <p className="rounded-lg bg-neutral-light/20 px-4 py-6 text-center text-sm text-neutral-dark">{t("contractors.history.noRecords")}</p>
        ) : (
          <div className="space-y-3">
            {days.map((dayGroup) => (
              <details key={dayGroup.day} className="group rounded-xl border border-neutral-light">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-xl bg-brand-navy/5 px-4 py-3 font-bold text-brand-navy [&::-webkit-details-marker]:hidden">
                  <span className="capitalize">{new Intl.DateTimeFormat(intlLocale, { timeZone: "UTC", dateStyle: "full" }).format(new Date(dayGroup.day + "T12:00:00Z"))}</span>
                  <span className="flex items-center gap-2 text-sm font-normal text-neutral-dark">{t("contractors.history.providersCount", { count: dayGroup.providers.length })} <span className="transition group-open:rotate-180">⌄</span></span>
                </summary>
                <div className="space-y-2 border-t border-neutral-light p-3">
                  {dayGroup.providers.map((providerGroup) => (
                    <details key={providerGroup.providerId} className="group/provider rounded-lg border border-neutral-light">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 font-semibold [&::-webkit-details-marker]:hidden">
                        <span>{providerGroup.company}</span>
                        <span className="text-sm font-normal text-neutral-dark">{t("contractors.history.workersCount", { count: providerGroup.employees.length })} <span className="inline-block transition group-open/provider:rotate-180">⌄</span></span>
                      </summary>
                      <div className="space-y-2 border-t border-neutral-light bg-neutral-light/10 p-3">
                        {providerGroup.employees.map((employeeGroup) => (
                          <details key={employeeGroup.employeeId} className="rounded-lg border border-neutral-light bg-white">
                            <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-2 [&::-webkit-details-marker]:hidden">
                              <span className="font-semibold text-brand-navy">{employeeGroup.name}</span>
                              <span className="text-sm text-neutral-dark">{t("contractors.history.recordsAccumulated", { count: employeeGroup.items.length, duration: format_duration(employeeGroup.workedMs) })}</span>
                            </summary>
                            <div className="overflow-x-auto border-t border-neutral-light">
                              <table className={tableClass}>
                                <caption className="sr-only">{t("contractors.history.movementsCaption", { name: employeeGroup.name })}</caption>
                                <thead><tr>
                                  <th scope="col" className={thClass}>{t("contractors.history.colEntry")}</th><th scope="col" className={thClass}>{t("contractors.history.colExit")}</th><th scope="col" className={thClass}>{t("contractors.history.colTimeInPlant")}</th><th scope="col" className={thClass}>{t("contractors.history.colResult")}</th><th scope="col" className={thClass}>{t("contractors.common.semaphore")}</th><th scope="col" className={thClass}>{t("contractors.history.colEpp")}</th><th scope="col" className={thClass}>{t("contractors.history.colNotes")}</th><th scope="col" className={thClass}>{t("contractors.history.colRegisteredBy")}</th>
                                </tr></thead>
                                <tbody>{employeeGroup.items.map((entry) => {
                                  const worked = get_worked_ms(entry);
                                  return <tr key={entry.id} className="hover:bg-neutral-light/10">
                                    <td className={tdClass}>{format_date_time(entry.enteredAt, locale)}</td>
                                    <td className={tdClass}>{entry.result === "DENEGADO" ? "—" : entry.exitedAt ? format_date_time(entry.exitedAt, locale) : <span className="font-bold text-brand-green">{t("contractors.history.insidePlant")}</span>}</td>
                                    <td className={tdClass}>{worked === null ? "—" : format_duration(worked)}</td>
                                    <td className={tdClass + " font-bold " + (entry.result === "PERMITIDO" ? "text-brand-green" : "text-red-700")}>{entry.result === "PERMITIDO" ? t("contractors.history.allowed") : t("contractors.history.denied")}</td>
                                    <td className={tdClass}><SemaphoreBadge semaphore={entry.semaphoreAtEntry} /></td>
                                    <td className={tdClass}>{entry.eppComplete ? t("contractors.history.eppComplete") : t("contractors.history.eppIncomplete")}</td>
                                    <td className={tdClass}>{[entry.denialReason, entry.notes].filter(Boolean).join(" · ") || "—"}</td>
                                    <td className={tdClass}>{entry.registeredByEmployeeNumber}{entry.exitRegisteredByEmployeeNumber && entry.exitRegisteredByEmployeeNumber !== entry.registeredByEmployeeNumber && <span className="block text-xs text-neutral-dark">{t("contractors.history.exitBy", { employee: entry.exitRegisteredByEmployeeNumber })}</span>}</td>
                                  </tr>;
                                })}</tbody>
                              </table>
                            </div>
                          </details>
                        ))}
                      </div>
                    </details>
                  ))}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>

      <p className="text-sm">
        <Link href="/contratistas/ingresos" className="font-bold text-brand-navy underline">{t("contractors.scan.back")}</Link>
      </p>
    </>
  );
}
