"use client";

import { useContext, useEffect, useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { primaryButtonClass } from "@/components/administracion/estilos";
import { ModuleCard } from "@/components/ui/ModuleCard";
import { ModuleIcon } from "@/components/ui/ModuleIcon";
import { PageHeader } from "@/components/ui/PageHeader";
import { OfflineOwnerContext } from "./OfflineShell";
import { download_offline_package, get_storage_usage, is_package_stale } from "@/lib/sin_conexion/cliente/preparar";

const megabyte = 1024 * 1024;

const newLinks = [
  { slug: "analisis-seguridad-jsa", href: "/sin-conexion/jsa/nuevo" },
  { slug: "trabajos-en-alturas", href: "/sin-conexion/alturas/nuevo" },
  { slug: "trabajos-calientes", href: "/sin-conexion/caliente/nuevo" },
  { slug: "espacios-confinados", href: "/sin-conexion/confinado/nuevo" },
] as const;

/** Inicio del modo sin conexión: estado del paquete, espacio usado y accesos. */
export function OfflineHome() {
  const t = useTranslations("offline.home");
  const p = useTranslations("permits");
  const nav = useTranslations("offline.shell");
  const locale = useLocale();
  const { loading, stored, pendingCount, reload } = useContext(OfflineOwnerContext);
  const [usage, set_usage] = useState<{ usedBytes: number; quotaBytes: number; ratio: number } | null>(null);
  const [message, set_message] = useState<string | null>(null);
  const [working, set_working] = useState(false);

  useEffect(() => {
    void get_storage_usage().then(set_usage).catch(() => null);
  }, []);

  if (loading) return null;
  if (!stored) return <p className="rounded-xl border border-neutral-light bg-white p-5 text-neutral-dark">{t("noPackage")}</p>;

  const stale = is_package_stale(stored.package.generatedAt);
  const refresh = async () => {
    set_working(true);
    const result = await download_offline_package({ warm: true });
    set_working(false);
    set_message(result.ok ? t("refreshed") : null);
    if (result.ok) reload();
  };

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("packageDate", { date: new Date(stored.package.generatedAt).toLocaleString(locale) })}
        actions={
          <button type="button" onClick={refresh} disabled={working} className={primaryButtonClass}>
            {working ? t("refreshing") : t("refresh")}
          </button>
        }
      />
      {message && <p role="status" className="mb-4 rounded-xl border border-brand-green bg-green-50 px-4 py-3 text-sm font-bold text-green-900">{message}</p>}
      {stale && <p className="mb-4 rounded-xl border border-brand-cyan bg-cyan-50 px-4 py-3 text-sm text-brand-navy">{t("stale")}</p>}
      <h2 className="mb-3 text-2xl uppercase">{t("newPermits")}</h2>
      <nav aria-label={t("newPermits")} className="grid gap-4 sm:grid-cols-2">
        {newLinks.map((link) => (
          <ModuleCard
            key={link.slug}
            plain
            title={p(`types.${link.slug}.name`)}
            description={p(`types.${link.slug}.description`)}
            href={link.href}
            icon={<ModuleIcon slug={link.slug === "analisis-seguridad-jsa" ? "jsa" : "permisos-trabajo"} />}
          />
        ))}
        <ModuleCard plain title={nav("inbox")} description={t("pendingCount", { count: pendingCount })} href="/sin-conexion/bandeja" icon={<ModuleIcon slug="pendientes-firma" />} badge={pendingCount} badgeLabel={t("pendingBadge")} />
      </nav>
      {usage && (
        <p className="mt-6 text-sm text-neutral-dark">
          {t("storage", { used: Math.round(usage.usedBytes / megabyte), quota: Math.round(usage.quotaBytes / megabyte) })}
          {usage.ratio > 0.8 && <span className="ml-2 font-bold text-brand-navy">{t("storageHigh")}</span>}
        </p>
      )}
    </>
  );
}
