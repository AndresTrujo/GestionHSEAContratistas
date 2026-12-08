import Link from "next/link";
import { RevokeDeviceButton } from "@/components/administracion/RevokeDeviceButton";
import { cardClass, secondaryButtonClass, tableClass, tdClass, thClass } from "@/components/administracion/estilos";
import { FormAlert } from "@/components/permisos/FormAlert";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { appTimeZone, type Locale } from "@/config/idiomas";
import { require_employee_permission } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_employee_full_name } from "@/lib/data/identidad";
import { get_locale, get_translator } from "@/lib/idioma/idioma";

interface OfflineDevicesPageProps {
  searchParams: Promise<{ error?: string; revocado?: string }>;
}

function format_time(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-MX", { timeZone: appTimeZone, dateStyle: "short", timeStyle: "short" }).format(
    new Date(iso),
  );
}

/** Dispositivos preparados para trabajar sin conexión; un administrador puede revocarlos (pérdida o robo). */
export default async function OfflineDevicesPage({ searchParams }: OfflineDevicesPageProps) {
  await require_employee_permission("roles:administrar");
  const { error, revocado } = await searchParams;
  const t = await get_translator();
  const locale = await get_locale();
  const { offlineDevices, employees } = get_repositories();
  const devices = await offlineDevices.list_all();
  const names = new Map<string, string>();
  for (const number of new Set(devices.map((device) => device.employeeNumber))) {
    const employee = await employees.find_by_number(number);
    names.set(number, employee ? `${number} · ${get_employee_full_name(employee)}` : number);
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("admin.title"), href: "/administracion" },
          { label: t("admin.sections.dispositivos.title") },
        ]}
      />
      <PageHeader
        title={t("admin.sections.dispositivos.title")}
        subtitle={t("admin.offlineDevices.subtitle")}
        actions={
          <Link href="/administracion" className={secondaryButtonClass}>
            {t("admin.offlineDevices.back")}
          </Link>
        }
      />
      {error === "not_found" && <FormAlert>{t("admin.offlineDevices.revokeFailed")}</FormAlert>}
      {revocado === "1" && (
        <p className="mb-5 rounded-xl border border-brand-green bg-green-50 px-4 py-3 text-sm font-bold text-green-900">
          {t("admin.offlineDevices.revokedOk")}
        </p>
      )}

      <section className={cardClass}>
        {devices.length === 0 ? (
          <p className="text-sm text-neutral-dark">{t("admin.offlineDevices.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={`${tableClass} min-w-[44rem]`}>
              <thead>
                <tr>
                  <th className={thClass}>{t("admin.offlineDevices.employee")}</th>
                  <th className={thClass}>{t("admin.offlineDevices.platform")}</th>
                  <th className={thClass}>{t("admin.offlineDevices.preparedAt")}</th>
                  <th className={thClass}>{t("admin.offlineDevices.refreshedAt")}</th>
                  <th className={thClass}>{t("admin.offlineDevices.status")}</th>
                  <th className={thClass} />
                </tr>
              </thead>
              <tbody>
                {devices.map((device) => (
                  <tr key={device.id}>
                    <td className={tdClass}>{names.get(device.employeeNumber)}</td>
                    <td className={tdClass}>{device.platform}</td>
                    <td className={tdClass}>{format_time(device.preparedAt, locale)}</td>
                    <td className={tdClass}>{format_time(device.lastRefreshedAt, locale)}</td>
                    <td className={tdClass}>
                      {device.revokedAt ? (
                        <StatusBadge tone="danger">
                          {t("admin.offlineDevices.revoked", { date: format_time(device.revokedAt, locale), by: device.revokedBy ?? "" })}
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone="success">{t("admin.offlineDevices.active")}</StatusBadge>
                      )}
                    </td>
                    <td className={tdClass}>{!device.revokedAt && <RevokeDeviceButton deviceId={device.id} />}</td>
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
