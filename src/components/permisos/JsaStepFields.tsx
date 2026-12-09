"use client";

import { memo, useContext, useEffect, useState } from "react";
import { useTranslations } from "use-intl";
import { inputClass, labelClass } from "@/components/administracion/estilos";
import {
  get_level_class,
  get_risk_level,
  get_step_residual_field,
  jsaRiskCountermeasures,
  jsaScale,
  requires_residual_risk,
  type JsaStepResidual,
} from "@/config/jsa";
import { HazardMultiSelect } from "./HazardMultiSelect";
import { get_jsa_step_anchor, JsaRiskReporterContext } from "./JsaRiskGate";

/** Sin fondo ni color de texto: los define el nivel elegido (evita conflictos entre bg-* y text-*). */
const selectBaseClass =
  "min-h-11 w-full rounded-lg border border-neutral-dark/60 px-3 py-2 text-base focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-cyan sm:min-h-10 sm:text-sm";

function ScaleSelect({
  name,
  label,
  srLabel,
  value,
  on_change,
}: {
  name: string;
  label: string;
  /** Complemento para lectores de pantalla (p. ej. " (probabilidad)"). */
  srLabel: string;
  value: number | null;
  on_change: (value: number | null) => void;
}) {
  return (
    <label className="block text-xs">
      <span className="mb-1 block font-bold text-brand-navy">
        {label}
        <span className="sr-only">{srLabel}</span>
      </span>
      <select
        name={name}
        value={value ?? ""}
        onChange={(event) =>
          on_change(event.target.value ? Number(event.target.value) : null)
        }
        className={`${selectBaseClass} font-bold ${
          value ? get_level_class(value) : "bg-white text-brand-navy"
        }`}
      >
        <option value="">—</option>
        {jsaScale.map((level) => (
          <option key={level} value={level} className={get_level_class(level)}>
            {level}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Fila de un paso del JSA: calcula R = P × S y pinta el contenedor con el color del riesgo. Si R ≥ 12 (riesgo
 * inaceptable) pide el riesgo residual: contramedidas aplicadas y P × S recalculados, que deben quedar por debajo
 * de 12; mientras no, avisa a JsaRiskGate para que no se pueda enviar el JSA.
 */
function JsaStepFieldsBase({
  row,
  hazards,
  on_hazards_change,
  on_description_change,
  initialStep,
  hazardNumbers,
}: {
  row: number;
  hazards: string[];
  on_hazards_change: (row: number, hazards: string[]) => void;
  on_description_change: (row: number, filled: boolean) => void;
  initialStep?: {
    description: string;
    controls: string;
    probability: number | null;
    severity: number | null;
    residual?: JsaStepResidual | null;
  };
  hazardNumbers?: readonly number[];
}) {
  const t = useTranslations("jsa");
  const reporter = useContext(JsaRiskReporterContext);
  const [probability, set_probability] = useState<number | null>(initialStep?.probability ?? null);
  const [severity, set_severity] = useState<number | null>(initialStep?.severity ?? null);
  const [residualProbability, set_residual_probability] = useState<number | null>(initialStep?.residual?.probability ?? null);
  const [residualSeverity, set_residual_severity] = useState<number | null>(initialStep?.residual?.severity ?? null);
  const [measures, set_measures] = useState<string[]>(initialStep?.residual?.measures ?? []);
  const [notes, set_notes] = useState(initialStep?.residual?.notes ?? "");

  const risk = probability && severity ? probability * severity : null;
  const level = risk ? get_risk_level(risk) : null;
  const needsResidual = risk !== null && requires_residual_risk(risk);
  const residualRisk = residualProbability && residualSeverity ? residualProbability * residualSeverity : null;
  const residualLevel = residualRisk ? get_risk_level(residualRisk) : null;
  const residualStillUnacceptable = residualRisk !== null && requires_residual_risk(residualRisk);
  const missingMeasure = measures.length === 0 && notes.trim() === "";
  const blocked = needsResidual && (residualRisk === null || residualStillUnacceptable || missingMeasure);
  const residualIssue = residualRisk === null
    ? t("residual.needsScale")
    : residualStillUnacceptable
      ? t("residual.stillUnacceptable")
      : t("residual.needsMeasure");

  useEffect(() => {
    reporter?.report_step(row, blocked);
  }, [reporter, row, blocked]);
  // Un paso que desaparece (p. ej. al cambiar de página) deja de bloquear.
  useEffect(() => () => reporter?.report_step(row, false), [reporter, row]);

  function toggle_measure(id: string) {
    set_measures((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  return (
    <fieldset
      id={get_jsa_step_anchor(row)}
      className={`scroll-mt-24 rounded-xl border p-4 transition-colors ${
        level ? `border-transparent ${level.className}` : "border-neutral-light bg-white"
      }`}
    >
      <legend className="rounded-full bg-brand-navy px-3 py-0.5 text-sm font-bold text-white">{t("analysis.step", { number: row })}</legend>
      <div className="grid gap-3 lg:grid-cols-[2fr_1fr_2fr_11rem]">
        <div>
          <label htmlFor={`step${row}Description`} className={labelClass}>
            {t("analysis.stepDescription")}
          </label>
          <textarea
            id={`step${row}Description`}
            name={`step${row}Description`}
            rows={2}
            defaultValue={initialStep?.description ?? ""}
            className={inputClass}
            onChange={(event) => on_description_change(row, event.target.value.trim().length > 0)}
          />
        </div>
        <HazardMultiSelect
          name={`step${row}Hazards`}
          value={hazards}
          on_change={(next) => on_hazards_change(row, next)}
          hazardNumbers={hazardNumbers}
        />
        <div>
          <label htmlFor={`step${row}Controls`} className={labelClass}>
            {t("analysis.controls")}
          </label>
          <textarea id={`step${row}Controls`} name={`step${row}Controls`} rows={2} defaultValue={initialStep?.controls ?? ""} className={inputClass} />
        </div>
        <div>
          <p
            aria-live="polite"
            className="mb-2 rounded bg-white/90 px-2 py-1 text-center text-xs font-bold text-brand-navy"
          >
            {risk && level ? t("analysis.riskValue", { risk, level: t(`riskLevels.${level.key}.label`) }) : t("analysis.riskEmpty")}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <ScaleSelect
              name={`step${row}P`}
              label="P"
              srLabel={t("analysis.probabilitySr")}
              value={probability}
              on_change={set_probability}
            />
            <ScaleSelect
              name={`step${row}S`}
              label="S"
              srLabel={t("analysis.severitySr")}
              value={severity}
              on_change={set_severity}
            />
          </div>
        </div>
      </div>

      {needsResidual && (
        <div className="mt-3 rounded-lg bg-white p-3 text-brand-navy">
          <p className="text-sm font-bold uppercase">{t("residual.sectionTitle")}</p>
          <p className="mb-3 text-xs">{t("residual.sectionHint")}</p>
          <div className="grid gap-3 lg:grid-cols-[2fr_2fr_11rem]">
            <fieldset>
              <legend className={labelClass}>{t("residual.measuresLegend")}</legend>
              {jsaRiskCountermeasures.map((item) => (
                <label key={item.id} className="flex min-h-11 items-start gap-2 py-1 text-sm sm:min-h-9">
                  <input
                    type="checkbox"
                    name={get_step_residual_field(row, "Measures")}
                    value={item.id}
                    checked={measures.includes(item.id)}
                    onChange={() => toggle_measure(item.id)}
                    className="mt-0.5 h-4 w-4 shrink-0"
                  />
                  <span>{t(`residual.countermeasures.${item.id}`)}</span>
                </label>
              ))}
            </fieldset>
            <div>
              <label htmlFor={get_step_residual_field(row, "Notes")} className={labelClass}>
                {t("residual.notes")}
              </label>
              <textarea
                id={get_step_residual_field(row, "Notes")}
                name={get_step_residual_field(row, "Notes")}
                rows={3}
                value={notes}
                onChange={(event) => set_notes(event.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <p
                aria-live="polite"
                className={`mb-2 rounded px-2 py-1 text-center text-xs font-bold ${residualLevel ? residualLevel.className : "bg-neutral-light/40 text-brand-navy"}`}
              >
                {residualRisk && residualLevel
                  ? t("residual.residualValue", { risk: residualRisk, level: t(`riskLevels.${residualLevel.key}.label`) })
                  : t("residual.residualEmpty")}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <ScaleSelect
                  name={get_step_residual_field(row, "P")}
                  label="P"
                  srLabel={t("residual.probabilitySr")}
                  value={residualProbability}
                  on_change={set_residual_probability}
                />
                <ScaleSelect
                  name={get_step_residual_field(row, "S")}
                  label="S"
                  srLabel={t("residual.severitySr")}
                  value={residualSeverity}
                  on_change={set_residual_severity}
                />
              </div>
            </div>
          </div>
          {blocked && <p role="status" className="mt-2 text-xs font-bold text-red-800">{residualIssue}</p>}
        </div>
      )}
    </fieldset>
  );
}

/** Memoizado: al escribir en un paso, los demás no se vuelven a renderizar (sus props no cambian). */
export const JsaStepFields = memo(JsaStepFieldsBase);
