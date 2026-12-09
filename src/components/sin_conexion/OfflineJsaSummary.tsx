"use client";

import { useContext, useEffect, useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { primaryButtonClass, tableClass, tdClass, thClass } from "@/components/administracion/estilos";
import { DetailCard } from "@/components/permisos/DetailCard";
import { FormAlert } from "@/components/permisos/FormAlert";
import { SectionCard } from "@/components/permisos/SectionCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  get_jsa_participants,
  get_jsa_selected_risk_ids,
  get_jsa_steps,
  get_level_class,
  get_participant_key,
  get_risk_level,
  jsaApprovalSignatures,
  jsaChecklists,
  jsaEnvironmental,
  jsaHazards,
  jsaPermitQuestions,
  requires_residual_risk,
} from "@/config/jsa";
import { get_hazard_name, get_risk_text } from "@/config/mensajes/peligros_jsa";
import { JsaResidualRiskCell, JsaUnacceptableRiskNotice } from "@/components/permisos/JsaRiskRecord";
import { get_offline_store } from "@/lib/sin_conexion/cliente/base_local";
import type { OfflineCapture } from "@/lib/sin_conexion/cliente/estados";
import { build_offline_jsa_view, download_offline_jsa_pdf, type OfflineJsaView } from "@/lib/sin_conexion/cliente/jsa_resumen";
import { OfflineOwnerContext } from "./OfflineShell";
import { OfflineSignatureBox } from "./OfflineSignatureBox";

/** Resumen de un JSA capturado sin conexión (`?captura=<clientId>`), con la misma estructura que el detalle en línea. */
export function OfflineJsaSummary() {
  const t = useTranslations("jsa");
  const o = useTranslations("offline.summary");
  const locale = useLocale();
  const { loading, stored } = useContext(OfflineOwnerContext);
  const [capture, set_capture] = useState<OfflineCapture | null | undefined>(undefined);
  const [downloading, set_downloading] = useState(false);
  const [error, set_error] = useState<string | null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("captura");
    if (!id) {
      set_capture(null);
      return;
    }
    void get_offline_store().then(async (store) => set_capture(await store.get_capture(id)));
  }, []);

  if (loading || capture === undefined) return null;
  const view: OfflineJsaView | null = stored && capture ? build_offline_jsa_view(capture, stored.package) : null;
  if (!stored || !capture || !view) {
    return <p className="rounded-xl border border-neutral-light bg-white p-5 text-neutral-dark">{o("notFound")}</p>;
  }

  const { permit, areaName } = view;
  const steps = get_jsa_steps(permit);
  const participants = get_jsa_participants(permit);
  const selectedRisks = get_jsa_selected_risk_ids(permit);
  const selectedChecklists = String(permit.fields.checklists ?? "").split(",");
  const selectedEnvironmental = String(permit.fields.environmental ?? "").split(",");
  const maxRisk = Math.max(...steps.map((step) => step.risk));
  const maxLevel = get_risk_level(maxRisk);
  const hasResidual = steps.some((step) => step.residual);
  // Captura guardada antes de exigir el riesgo residual: el servidor la rechazará al sincronizar.
  const hasUnmitigated = steps.some((step) => !step.residual && requires_residual_risk(step.risk));
  const requiresPermit = jsaPermitQuestions.some((question) => permit.fields[question.field] === "yes");
  // Mismo recuadro que en línea, solo de consulta; quien firma es el nombre guardado o, si falta, el dado.
  const render_box = (key: string, label: string, fallbackName: string) => {
    const signature = permit.signatures.find((item) => item.key === key);
    return (
      <OfflineSignatureBox
        key={key}
        label={label}
        readOnly
        signature={signature?.image ? { image: signature.image, signerName: signature.employeeName ?? fallbackName, signedAt: signature.signedAt } : null}
      />
    );
  };

  const download = async () => {
    set_error(null);
    set_downloading(true);
    try {
      if (!(await download_offline_jsa_pdf(view, stored.package))) set_error(o("pdfNoTemplate"));
    } catch {
      set_error(o("pdfError"));
    } finally {
      set_downloading(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={<StatusBadge tone="info">{o("badge")}</StatusBadge>}
        title={String(permit.fields.folio)}
        subtitle={`${t("breadcrumb")} · ${o("capturedAt", { date: new Date(capture.capturedAt).toLocaleString(locale) })}`}
        actions={
          <button type="button" onClick={download} disabled={downloading} className={primaryButtonClass}>
            {downloading ? o("generating") : t("detail.downloadPdf")}
          </button>
        }
      />
      {error && <FormAlert>{error}</FormAlert>}
      <p className="mb-5">
        <span className={`inline-block rounded px-2.5 py-1 text-sm font-bold ${maxLevel.className}`}>
          {t("detail.maxRisk", { risk: maxRisk, level: t(`riskLevels.${maxLevel.key}.label`) })}
        </span>
      </p>
      {hasUnmitigated && <FormAlert>{t("residual.errorUnmitigated")}</FormAlert>}
      <JsaUnacceptableRiskNotice steps={steps} />

      <DetailCard
        items={[
          { label: t("detail.jobName"), value: String(permit.fields.jobName) },
          { label: t("detail.location"), value: String(permit.fields.location) },
          { label: t("detail.areaDepartment"), value: areaName || "—" },
          { label: t("detail.requesterUnit"), value: String(permit.fields.company) },
          { label: t("detail.dateTime"), value: `${String(permit.fields.date)} · ${String(permit.fields.time)}` },
          { label: t("detail.registeredBy"), value: stored.package.actor.name },
        ]}
      />

      <div className="mb-6">
        <SectionCard title={t("form.permitTitle")}>
          <p className="text-sm">
            {requiresPermit
              ? jsaPermitQuestions.filter((question) => permit.fields[question.field] === "yes").map((question) => t(`permitQuestions.${question.field}`)).join(", ")
              : t("detail.noPermitRequired")}
          </p>
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard title={t("analysis.title")}>
          <div className="overflow-x-auto rounded-xl border border-neutral-light">
            <table className={tableClass}>
              <caption className="sr-only">{t("analysis.title")}</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>{t("detail.tableNumber")}</th>
                  <th scope="col" className={thClass}>{t("detail.tableSteps")}</th>
                  <th scope="col" className={thClass}>{t("detail.tableHazard")}</th>
                  <th scope="col" className={thClass}>{t("detail.tableControls")}</th>
                  <th scope="col" className={thClass}>{t("detail.tableProbability")}</th>
                  <th scope="col" className={thClass}>{t("detail.tableSeverity")}</th>
                  <th scope="col" className={thClass}>{t("detail.tableRisk")}</th>
                  {hasResidual && <th scope="col" className={thClass}>{t("residual.tableResidual")}</th>}
                </tr>
              </thead>
              <tbody>
                {steps.map((step) => {
                  const level = get_risk_level(step.risk);
                  const levelLabel = t(`riskLevels.${level.key}.label`);
                  return (
                    <tr key={step.number}>
                      <td className={`${tdClass} font-bold`}>{step.number}</td>
                      <td className={tdClass}>{step.description}</td>
                      <td className={tdClass}>{step.hazards}</td>
                      <td className={tdClass}>{step.controls}</td>
                      <td className={tdClass}><span className={`inline-block rounded px-2 py-0.5 font-bold ${get_level_class(step.probability)}`}>{step.probability}</span></td>
                      <td className={tdClass}><span className={`inline-block rounded px-2 py-0.5 font-bold ${get_level_class(step.severity)}`}>{step.severity}</span></td>
                      <td className={tdClass}><span title={levelLabel} className={`inline-block whitespace-nowrap rounded px-2 py-0.5 font-bold ${level.className}`}>{step.risk} · {levelLabel}</span></td>
                      {hasResidual && <td className={tdClass}><JsaResidualRiskCell step={step} /></td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      {selectedRisks.length > 0 && (
        <div className="mb-6">
          <SectionCard title={t("detail.selectedRisks")}>
            <ul className="space-y-1 text-sm">
              {jsaHazards.flatMap((hazard) =>
                hazard.risks.filter((risk) => selectedRisks.includes(risk.id)).map((risk) => (
                  <li key={risk.id}><strong>{risk.id}</strong> {get_hazard_name(hazard, locale)}: {get_risk_text(risk, locale)}</li>
                )),
              )}
            </ul>
          </SectionCard>
        </div>
      )}

      <DetailCard
        items={[
          {
            label: t("detail.checklists"),
            value: jsaChecklists.filter((item) => selectedChecklists.includes(item.slug)).map((item) => t(`checklists.${item.slug}`)).join(", ") || t("detail.none"),
          },
          {
            label: t("detail.environmental"),
            value:
              [
                ...jsaEnvironmental.filter((item) => selectedEnvironmental.includes(item.slug)).map((item) => t(`environmental.${item.slug}`)),
                ...(permit.fields.environmentalOther ? [t("detail.otherValue", { value: String(permit.fields.environmentalOther) })] : []),
              ].join(", ") || t("detail.none"),
          },
        ]}
      />

      <div className="mb-6">
        <SectionCard title={t("detail.participantsTitle")}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((participant) => render_box(get_participant_key(participant.position), participant.name, participant.name))}
          </div>
        </SectionCard>
      </div>

      <SectionCard title={t("detail.approvalsTitle")}>
        <p className="mb-3 rounded-lg border border-brand-cyan bg-cyan-50/50 px-3 py-2 text-sm text-brand-navy">{t.rich("detail.selfApprovalNotice", { strong: (chunks) => <strong>{chunks}</strong> })}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {jsaApprovalSignatures.map((item) =>
            item.key === "executor" ? (
              render_box(item.key, t(`approvals.${item.key}.label`), stored.package.actor.name)
            ) : (
              <OfflineSignatureBox key={item.key} label={t(`approvals.${item.key}.label`)} readOnly signature={null} notRequired={t("selfApprovalSkipped")} />
            ),
          )}
        </div>
      </SectionCard>
    </>
  );
}
