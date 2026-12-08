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
} from "@/config/jsa";
import { get_hazard_name, get_risk_text } from "@/config/mensajes/peligros_jsa";
import type { PermitSignature } from "@/domain/permisos";
import { get_offline_store } from "@/lib/sin_conexion/cliente/base_local";
import type { OfflineCapture } from "@/lib/sin_conexion/cliente/estados";
import { build_offline_jsa_view, download_offline_jsa_pdf, type OfflineJsaView } from "@/lib/sin_conexion/cliente/jsa_resumen";
import { OfflineOwnerContext } from "./OfflineShell";

/** Recuadro de una firma: el trazo si ya se firmó, o «Pendiente». */
function SignatureCell({ label, signature, pending, signed }: { label: string; signature: PermitSignature | undefined; pending: string; signed: string }) {
  return (
    <div className="rounded-xl border border-neutral-light p-3 text-sm">
      <p className="mb-2 font-bold text-brand-navy">{label}</p>
      {signature ? (
        <>
          <StatusBadge tone="success">{signed}</StatusBadge>
          {signature.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={signature.image} alt="" className="mt-2 h-16 w-auto rounded border border-neutral-light bg-white" />
          )}
        </>
      ) : (
        <StatusBadge tone="warning">{pending}</StatusBadge>
      )}
    </div>
  );
}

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
  const requiresPermit = jsaPermitQuestions.some((question) => permit.fields[question.field] === "yes");
  const signature_of = (key: string) => permit.signatures.find((item) => item.key === key);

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
            {participants.map((participant) => (
              <SignatureCell
                key={participant.position}
                label={`${participant.name} · ${participant.job} · ${participant.company}`}
                signature={signature_of(get_participant_key(participant.position))}
                pending={o("pending")}
                signed={o("signed")}
              />
            ))}
          </div>
        </SectionCard>
      </div>

      <SectionCard title={t("detail.approvalsTitle")}>
        <p className="mb-3 rounded-lg border border-brand-cyan bg-cyan-50/50 px-3 py-2 text-sm text-brand-navy">{t.rich("detail.selfApprovalNotice", { strong: (chunks) => <strong>{chunks}</strong> })}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {jsaApprovalSignatures.map((item) =>
            item.key === "executor" ? (
              <SignatureCell key={item.key} label={t(`approvals.${item.key}.label`)} signature={signature_of(item.key)} pending={o("pending")} signed={o("signed")} />
            ) : (
              <div key={item.key} className="rounded-xl border border-neutral-light bg-neutral-light/20 p-3 text-sm">
                <p className="mb-2 font-bold text-brand-navy">{t(`approvals.${item.key}.label`)}</p>
                <p className="text-neutral-dark">{t("selfApprovalSkipped")}</p>
              </div>
            ),
          )}
        </div>
      </SectionCard>
    </>
  );
}
