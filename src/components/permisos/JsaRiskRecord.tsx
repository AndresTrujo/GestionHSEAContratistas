"use client";

import { useTranslations } from "use-intl";
import { get_jsa_step_final_risk, get_risk_level, type JsaStep } from "@/config/jsa";

/** Celda «Riesgo residual» de la tabla de pasos: riesgo inicial inaceptable, contramedidas y P × S recalculados. */
export function JsaResidualRiskCell({ step }: { step: JsaStep }) {
  const t = useTranslations("jsa");
  if (!step.residual) return <span className="text-neutral-dark">—</span>;
  const level = get_risk_level(step.residual.risk);
  const levelLabel = t(`riskLevels.${level.key}.label`);
  return (
    <div className="min-w-48 space-y-1">
      <p className="text-xs font-bold text-red-800">{t("residual.initialUnacceptable", { risk: step.risk })}</p>
      <p>
        <span title={levelLabel} className={`inline-block whitespace-nowrap rounded px-2 py-0.5 font-bold ${level.className}`}>
          {step.residual.risk} · {levelLabel}
        </span>{" "}
        <span className="text-xs">
          {t("residual.residualScale", { probability: step.residual.probability, severity: step.residual.severity })}
        </span>
      </p>
      {step.residual.measures.length > 0 && (
        <div className="text-xs">
          <p className="font-bold">{t("residual.measuresLabel")}</p>
          <ul className="ml-4 list-disc">
            {step.residual.measures.map((id) => (
              <li key={id}>{t(`residual.countermeasures.${id}`)}</li>
            ))}
          </ul>
        </div>
      )}
      {step.residual.notes && <p className="text-xs">{step.residual.notes}</p>}
    </div>
  );
}

/**
 * Registro visible de que el JSA tuvo pasos con riesgo inaceptable y se mitigaron: pasos, riesgo residual máximo y aviso.
 * No muestra nada si ningún paso requirió riesgo residual.
 */
export function JsaUnacceptableRiskNotice({ steps }: { steps: JsaStep[] }) {
  const t = useTranslations("jsa");
  const mitigated = steps.filter((step) => step.residual);
  if (mitigated.length === 0) return null;
  const maxFinal = Math.max(...steps.map(get_jsa_step_final_risk));
  const maxLevel = get_risk_level(maxFinal);
  return (
    <div role="note" className="mb-5 rounded-xl border border-orange-400 bg-orange-50 px-4 py-3 text-sm text-brand-navy">
      <p className="mb-1 font-bold uppercase">{t("residual.noticeTitle")}</p>
      <p className="mb-2">
        {t("residual.noticeBody", { count: mitigated.length, steps: mitigated.map((step) => step.number).join(", ") })}
      </p>
      <span className={`inline-block rounded px-2.5 py-1 text-sm font-bold ${maxLevel.className}`}>
        {t("residual.maxResidual", { risk: maxFinal, level: t(`riskLevels.${maxLevel.key}.label`) })}
      </span>
    </div>
  );
}
