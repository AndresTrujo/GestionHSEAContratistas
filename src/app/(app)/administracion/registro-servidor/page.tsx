import Link from "next/link";
import { ServerErrorAlert } from "@/components/administracion/ServerErrorAlert";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type BadgeTone } from "@/components/ui/StatusBadge";
import {
  cardClass,
  inputClass,
  labelClass,
  secondaryButtonClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/administracion/estilos";
import { serverLogLevels, type ServerLogLevel } from "@/domain/registro_servidor";
import { require_employee_permission } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { appTimeZone, type Locale } from "@/config/idiomas";
import { get_locale, get_translator } from "@/lib/idioma/idioma";
import { alertWindowHours, count_recent_server_errors } from "@/lib/registro/alerta";

interface ServerLogPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const maxEntries = 200;
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

// Tono de la etiqueta de cada nivel (la etiqueta lleva símbolo además de color).
const levelTone: Record<ServerLogLevel, BadgeTone> = {
  ERROR: "danger",
  WARN: "warning",
  INFO: "neutral",
};

function read_param(params: Record<string, string | string[] | undefined>, name: string): string {
  const value = params[name];
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

/** Fecha y hora con segundos (horas de Ciudad de México), en el formato del idioma elegido. */
function format_time(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-MX", { timeZone: appTimeZone, dateStyle: "short", timeStyle: "medium" }).format(
    new Date(iso),
  );
}

export default async function ServerLogPage({ searchParams }: ServerLogPageProps) {
  await require_employee_permission("auditoria:ver");
  const t = await get_translator();
  const locale = await get_locale();
  const params = await searchParams;
  const level = read_param(params, "nivel");
  const source = read_param(params, "origen");
  const from = read_param(params, "desde");
  const to = read_param(params, "hasta");

  const [entries, recentErrors] = await Promise.all([
    get_repositories().serverLog.search_entries({
      level: (serverLogLevels as readonly string[]).includes(level) ? (level as ServerLogLevel) : undefined,
      source: source || undefined,
      from: isoDatePattern.test(from) ? from : undefined,
      to: isoDatePattern.test(to) ? to : undefined,
      limit: maxEntries,
    }),
    count_recent_server_errors(),
  ]);

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("admin.title"), href: "/administracion" },
          { label: t("admin.sections.registro-servidor.title") },
        ]}
      />
      <PageHeader
        title={t("admin.sections.registro-servidor.title")}
        subtitle={t("admin.serverLog.subtitle", { max: maxEntries })}
        actions={
          <Link href="/administracion" className={secondaryButtonClass}>
            {t("admin.serverLog.back")}
          </Link>
        }
      />

      {recentErrors !== null && recentErrors > 0 && (
        <ServerErrorAlert count={recentErrors} windowHours={alertWindowHours} />
      )}

      <section className={cardClass}>
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="nivel" className={labelClass}>{t("admin.serverLog.level")}</label>
            <select id="nivel" name="nivel" defaultValue={level} className={inputClass}>
              <option value="">{t("admin.serverLog.allLevels")}</option>
              {serverLogLevels.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="origen" className={labelClass}>{t("admin.serverLog.source")}</label>
            <input id="origen" name="origen" defaultValue={source} className={inputClass} />
          </div>
          <div>
            <label htmlFor="desde" className={labelClass}>{t("admin.common.from")}</label>
            <input id="desde" name="desde" type="date" defaultValue={from} className={inputClass} />
          </div>
          <div>
            <label htmlFor="hasta" className={labelClass}>{t("admin.common.to")}</label>
            <input id="hasta" name="hasta" type="date" defaultValue={to} className={inputClass} />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <button type="submit" className={secondaryButtonClass}>{t("admin.common.filter")}</button>
          </div>
        </form>
      </section>

      <section className={cardClass}>
        {entries.length === 0 ? (
          <p className="text-sm text-neutral-dark">{t("admin.serverLog.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={`${tableClass} min-w-[40rem]`}>
              <thead>
                <tr>
                  <th className={thClass}>{t("admin.common.date")}</th>
                  <th className={thClass}>{t("admin.serverLog.level")}</th>
                  <th className={thClass}>{t("admin.serverLog.sourceColumn")}</th>
                  <th className={thClass}>{t("admin.serverLog.messageColumn")}</th>
                  <th className={thClass}>{t("admin.serverLog.contextColumn")}</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className={tdClass}>{format_time(entry.occurredAt, locale)}</td>
                    <td className={tdClass}>
                      <StatusBadge tone={levelTone[entry.level]}>{entry.level}</StatusBadge>
                    </td>
                    <td className={tdClass}>{entry.source}</td>
                    <td className={tdClass}>
                      {entry.message}
                      {entry.detail && (
                        <details className="mt-1">
                          <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-lg text-xs font-bold text-brand-navy underline focus-visible:outline-brand-navy sm:min-h-10">
                            {t("admin.serverLog.viewStack")}
                          </summary>
                          <pre className="mt-1 max-w-xl overflow-x-auto whitespace-pre-wrap text-xs">{entry.detail}</pre>
                        </details>
                      )}
                    </td>
                    <td className={tdClass}>
                      <code className="break-all text-xs">{JSON.stringify(entry.context)}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
