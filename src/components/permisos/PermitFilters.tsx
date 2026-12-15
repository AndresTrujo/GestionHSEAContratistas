"use client";

import { useTranslations } from "use-intl";
import { inputClass, labelClass, primaryButtonClass } from "@/components/administracion/estilos";
import type { PermitFilters as Filters } from "@/lib/permisos/busqueda";

/** Búsqueda por folio o nombre y rango de fechas (GET: el estado vive en la URL). */
export function PermitFilters({ filters, areaOptions }: { filters: Filters; areaOptions?: { id: number; name: string }[] }) {
  const t = useTranslations("permits.filters");
  return (
    <form method="get" className="mb-6 rounded-xl border border-neutral-light bg-white p-4 shadow-sm">
      <div className={`grid gap-3 sm:grid-cols-2 ${areaOptions ? "lg:grid-cols-[1fr_12rem_11rem_11rem_auto]" : "lg:grid-cols-[1fr_11rem_11rem_auto]"} lg:items-end`}>
        <div>
          <label htmlFor="q" className={labelClass}>{t("search")}</label>
          <input id="q" name="q" type="search" defaultValue={filters.query} placeholder={t("searchPlaceholder")} className={inputClass} />
        </div>
        {areaOptions && (
          <div>
            <label htmlFor="area" className={labelClass}>{t("area")}</label>
            <select id="area" name="area" defaultValue={filters.area} className={inputClass}>
              <option value="">{t("areaAll")}</option>
              {areaOptions.map((option) => (
                <option key={option.id} value={String(option.id)}>{option.name}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="desde" className={labelClass}>{t("from")}</label>
          <input id="desde" name="desde" type="date" defaultValue={filters.from} className={inputClass} />
        </div>
        <div>
          <label htmlFor="hasta" className={labelClass}>{t("to")}</label>
          <input id="hasta" name="hasta" type="date" defaultValue={filters.to} className={inputClass} />
        </div>
        <button type="submit" className={primaryButtonClass}>
          {t("submit")}
        </button>
      </div>
      <p className="mt-3 text-xs text-neutral-dark">
        {t("hint")}
      </p>
    </form>
  );
}
