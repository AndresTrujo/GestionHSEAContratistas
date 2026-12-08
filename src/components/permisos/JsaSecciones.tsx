"use client";

import { useTranslations } from "use-intl";
import { inputClass, labelClass } from "@/components/administracion/estilos";
import {
  get_level_class,
  get_risk_level,
  jsaChecklists,
  jsaEnvironmental,
  jsaPermitQuestions,
  jsaProbabilityLevels,
  jsaSeverityLevels,
} from "@/config/jsa";
import type { WorkPermit } from "@/domain/permisos";
import { SectionCard } from "./SectionCard";

/*
 * Secciones del formulario del JSA que son marcado puro (sin datos del servidor): las comparten la pantalla en
 * línea y la captura sin conexión, para que ambas pidan exactamente lo mismo.
 */

const optionClass =
  "flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 text-sm has-[:checked]:border-brand-navy has-[:checked]:bg-brand-navy has-[:checked]:text-white sm:min-h-10";

/** Leyenda de probabilidad, severidad y nivel de riesgo (matriz P × S). */
export function JsaLegend() {
  const t = useTranslations("jsa");
  return (
    <div className="mt-5 grid gap-3 text-xs lg:grid-cols-3">
      <div>
        <h3 className="mb-1 text-sm font-bold uppercase text-brand-navy">{t("form.legendProbability")}</h3>
        {jsaProbabilityLevels.map((level) => (
          <p key={level.value} className={`mb-1 rounded px-2 py-1 ${get_level_class(level.value)}`}>
            <strong>
              {level.value} · {t(`probability.${level.value}.label`)}:
            </strong>{" "}
            {t(`probability.${level.value}.description`)}
          </p>
        ))}
      </div>
      <div>
        <h3 className="mb-1 text-sm font-bold uppercase text-brand-navy">{t("form.legendSeverity")}</h3>
        {jsaSeverityLevels.map((level) => (
          <p key={level.value} className={`mb-1 rounded px-2 py-1 ${get_level_class(level.value)}`}>
            <strong>
              {level.value} · {t(`severity.${level.value}.label`)}:
            </strong>{" "}
            {t(`severity.${level.value}.description`)}
          </p>
        ))}
      </div>
      <div>
        <h3 className="mb-1 text-sm font-bold uppercase text-brand-navy">{t("form.legendRisk")}</h3>
        {[4, 8, 12, 16].map((risk) => {
          const level = get_risk_level(risk);
          return (
            <p key={risk} className={`mb-1 rounded px-2 py-1 ${level.className}`}>
              <strong>
                {risk === 4 ? "R ≤ 4" : risk === 8 ? "5 – 8" : risk === 12 ? "9 – 12" : "R > 12"} · {t(`riskLevels.${level.key}.label`)}:
              </strong>{" "}
              {t(`riskLevels.${level.key}.description`)}
            </p>
          );
        })}
      </div>
    </div>
  );
}

/** Paso 2: ¿el trabajo requiere permiso de alturas, espacios confinados, trabajos calientes…? */
export function JsaPermitQuestions({ editingPermit }: { editingPermit?: WorkPermit | null }) {
  const t = useTranslations("jsa");
  return (
    <SectionCard step={2} title={t("form.permitTitle")} description={t("form.permitDescription")}>
      <div className="grid gap-3 sm:grid-cols-2">
        {jsaPermitQuestions.map((question) => (
          <fieldset key={question.field} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-light p-3">
            <legend className="sr-only">{t(`permitQuestions.${question.field}`)}</legend>
            <span aria-hidden="true" className="flex-1 basis-40 text-sm font-bold text-brand-navy">
              {t(`permitQuestions.${question.field}`)}
            </span>
            <span className="flex gap-2">
              <label className={optionClass}>
                <input type="radio" name={question.field} value="yes" required defaultChecked={editingPermit?.fields[question.field] === "yes"} className="h-4 w-4" /> {t("form.yes")}
              </label>
              <label className={optionClass}>
                <input type="radio" name={question.field} value="no" required defaultChecked={editingPermit?.fields[question.field] === "no"} className="h-4 w-4" /> {t("form.no")}
              </label>
            </span>
          </fieldset>
        ))}
      </div>
    </SectionCard>
  );
}

/** Paso 5: listas de verificación y aspectos ambientales. */
export function JsaChecklistsSection({ editingPermit }: { editingPermit?: WorkPermit | null }) {
  const t = useTranslations("jsa");
  return (
    <SectionCard step={5} title={t("form.checklistsTitle")} description={t("form.checklistsDescription")}>
      <div className="grid gap-4 lg:grid-cols-2">
        <fieldset className="rounded-xl border border-neutral-light p-4">
          <legend className="px-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t("form.checklistsLegend")}</legend>
          {jsaChecklists.map((item) => (
            <label key={item.slug} className="flex min-h-11 items-center gap-2 text-sm sm:min-h-10">
              <input type="checkbox" name="checklists" value={item.slug} defaultChecked={String(editingPermit?.fields.checklists ?? "").split(",").includes(item.slug)} className="h-4 w-4" />
              {t(`checklists.${item.slug}`)}
            </label>
          ))}
        </fieldset>
        <fieldset className="rounded-xl border border-neutral-light p-4">
          <legend className="px-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t("form.environmentalLegend")}</legend>
          <p className="mb-1 text-xs text-neutral-dark">{t("form.environmentalHint")}</p>
          {jsaEnvironmental.map((item) => (
            <label key={item.slug} className="flex min-h-11 items-center gap-2 text-sm sm:min-h-10">
              <input type="checkbox" name="environmental" value={item.slug} defaultChecked={String(editingPermit?.fields.environmental ?? "").split(",").includes(item.slug)} className="h-4 w-4" />
              {t(`environmental.${item.slug}`)}
            </label>
          ))}
          <label htmlFor="campo-environmentalOther" className={`${labelClass} mt-2`}>
            {t("form.other")}
          </label>
          <input id="campo-environmentalOther" name="environmentalOther" defaultValue={String(editingPermit?.fields.environmentalOther ?? "")} placeholder={t("form.other")} className={inputClass} />
        </fieldset>
      </div>
    </SectionCard>
  );
}
