"use client";

import { useContext, useEffect, useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { primaryButtonClass } from "@/components/administracion/estilos";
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
    <div className="space-y-4">
      <h1 className="text-4xl uppercase">{t("title")}</h1>
      <p className="text-neutral-dark">{t("packageDate", { date: new Date(stored.package.generatedAt).toLocaleString(locale) })}</p>
      {stale && <p className="rounded-lg border border-brand-cyan bg-white p-3 text-brand-navy">{t("stale")}</p>}
      {usage && (
        <p className="text-sm text-neutral-dark">
          {t("storage", { used: Math.round(usage.usedBytes / megabyte), quota: Math.round(usage.quotaBytes / megabyte) })}
          {usage.ratio > 0.8 && <span className="ml-2 font-bold text-brand-navy">{t("storageHigh")}</span>}
        </p>
      )}
      <nav aria-label={t("newPermits")} className="flex flex-wrap gap-2">
        {newLinks.map((link) => (
          <a key={link.slug} href={link.href} className="rounded-lg border border-brand-navy px-4 py-2 text-sm font-bold text-brand-navy hover:bg-brand-navy hover:text-white">
            {p(`types.${link.slug}.name`)}
          </a>
        ))}
      </nav>
      <p className="font-bold text-brand-navy">{t("pendingCount", { count: pendingCount })}</p>
      <button type="button" onClick={refresh} disabled={working} className={primaryButtonClass}>
        {working ? t("refreshing") : t("refresh")}
      </button>
      {message && <p role="status" className="text-brand-green">{message}</p>}
    </div>
  );
}
