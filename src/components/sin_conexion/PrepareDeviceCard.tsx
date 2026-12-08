"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "use-intl";
import { InstallTutorial } from "@/components/layout/InstallTutorial";
import { primaryButtonClass, secondaryButtonClass } from "@/components/administracion/estilos";
import { can_prepare_here, download_offline_package, is_ios, type PrepareResult } from "@/lib/sin_conexion/cliente/preparar";

/** Tarjeta de /inicio (solo con el permiso `sin_conexion:usar`): descarga el paquete y guarda las pantallas. */
export function PrepareDeviceCard() {
  const t = useTranslations("offline.prepare");
  const [canPrepare, set_can_prepare] = useState(true);
  const [working, set_working] = useState(false);
  const [result, set_result] = useState<PrepareResult | null>(null);

  useEffect(() => {
    set_can_prepare(can_prepare_here());
  }, []);

  const prepare = async () => {
    set_working(true);
    set_result(await download_offline_package({ warm: true }));
    set_working(false);
  };

  return (
    <section className="rounded-xl border border-neutral-light bg-white p-5">
      <h2 className="text-xl uppercase">{t("title")}</h2>
      <p className="mb-3 mt-1 text-neutral-dark">{t("description")}</p>
      {!canPrepare && is_ios() ? (
        <div className="space-y-3">
          <p className="text-brand-navy">{t("needInstall")}</p>
          <InstallTutorial />
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={prepare} disabled={working} className={primaryButtonClass}>
            {working ? t("working") : t("button")}
          </button>
          <a className={`${secondaryButtonClass} gap-2`} href="/sin-conexion">
            {/* Ícono de «sin internet»: señal de wifi tachada. */}
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 2l20 20" />
              <path d="M8.5 16.4a5 5 0 0 1 7 0" />
              <path d="M2 8.8a15 15 0 0 1 4.2-2.6" />
              <path d="M10.7 5.1A15 15 0 0 1 22 8.8" />
              <path d="M5 12.9a10 10 0 0 1 5.2-2.7" />
              <path d="M13.9 10.3a10 10 0 0 1 5.1 2.6" />
              <path d="M12 20h.01" />
            </svg>
            {t("open")}
          </a>
        </div>
      )}
      {result?.ok && <p role="status" className="mt-3 text-brand-green">{t("done")}</p>}
      {result && !result.ok && <p role="alert" className="mt-3 text-brand-navy">{t(`errors.${result.errorCode}`)}</p>}
    </section>
  );
}
