"use client";

import { useLocale, useTranslations } from "use-intl";
import { labelClass } from "@/components/administracion/estilos";
import { jsaHazards, jsaRiskIds } from "@/config/jsa";
import { get_hazard_name, get_risk_text } from "@/config/mensajes/peligros_jsa";

interface HazardMultiSelectProps {
  /** Nombre del campo enviado (ids separados por coma). */
  name: string;
  value: string[];
  on_change: (value: string[]) => void;
  /** Solo estas categorías de peligro (números de `jsaHazards`); las que ya tienen riesgos marcados se conservan. Sin él, todas. */
  hazardNumbers?: readonly number[];
}

/**
 * Selector múltiple de peligros/riesgos (ids "3.1", "27.1"…): se abre un panel con la lista agrupada por peligro y se
 * marcan los que apliquen al paso. Envía los ids como una cadena separada por comas.
 */
export function HazardMultiSelect({ name, value, on_change, hazardNumbers }: HazardMultiSelectProps) {
  const t = useTranslations("jsa.analysis");
  const locale = useLocale();
  function toggle(id: string) {
    const next = value.includes(id) ? value.filter((item) => item !== id) : [...value, id];
    on_change(next.sort((first, second) => jsaRiskIds.indexOf(first) - jsaRiskIds.indexOf(second)));
  }

  return (
    <div>
      <span aria-hidden="true" className={labelClass}>
        {t("hazardNumber")}
      </span>
      <input type="hidden" name={name} value={value.join(", ")} />
      <details className="relative">
        <summary className="flex min-h-11 cursor-pointer items-center rounded-lg border border-neutral-dark/60 bg-white px-3 py-2 text-sm text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-navy sm:min-h-10">
          <span className="sr-only">{t("hazardNumber")}: </span>
          {value.length === 0 ? <span className="text-neutral-dark">{t("hazardPlaceholder")}</span> : value.join(", ")}
        </summary>
        <div className="absolute left-0 z-20 mt-1 max-h-72 w-[min(28rem,90vw)] overflow-y-auto rounded-xl border border-neutral-light bg-white p-3 text-sm text-brand-navy shadow-lg">
          {jsaHazards
            .filter((hazard) => !hazardNumbers || hazardNumbers.includes(hazard.number) || hazard.risks.some((risk) => value.includes(risk.id)))
            .map((hazard) => (
            <div key={hazard.number} className="mb-2">
              <p className="font-bold">
                {hazard.number}. {get_hazard_name(hazard, locale)}
              </p>
              {hazard.risks.map((risk) => (
                <label key={risk.id} className="ml-3 flex min-h-11 items-start gap-2 py-2 sm:min-h-10 sm:py-1.5">
                  <input type="checkbox" checked={value.includes(risk.id)} onChange={() => toggle(risk.id)} className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <strong>{risk.id}</strong> {get_risk_text(risk, locale)}
                  </span>
                </label>
              ))}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
