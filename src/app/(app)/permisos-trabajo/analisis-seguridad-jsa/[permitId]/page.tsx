import { DeletePermitButton } from "@/components/permisos/DeletePermitButton";
import { notFound } from "next/navigation";
import { tableClass, tdClass, thClass } from "@/components/administracion/estilos";
import { DetailCard } from "@/components/permisos/DetailCard";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitDetailHeader } from "@/components/permisos/PermitDetailHeader";
import { SectionCard } from "@/components/permisos/SectionCard";
import { SignatureBox, format_date_time } from "@/components/permisos/SignatureBox";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { DisclosureCard } from "@/components/ui/DisclosureCard";
import {
  get_level_class,
  get_jsa_participants,
  get_jsa_selected_risk_ids,
  get_jsa_step_final_risk,
  get_jsa_steps,
  get_participant_key,
  get_risk_level,
  is_jsa_self_approved,
  jsaApprovalSignatures,
  jsaChecklists,
  jsaEnvironmental,
  jsaHazards,
  jsaPermitQuestions,
  jsaSlug,
} from "@/config/jsa";
import { es } from "@/config/mensajes/es";
import { get_hazard_name, get_risk_text } from "@/config/mensajes/peligros_jsa";
import { JsaResidualRiskCell, JsaUnacceptableRiskNotice } from "@/components/permisos/JsaRiskRecord";
import { get_locale, get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { can_access_permit, can_edit_permit, require_permit_actor } from "@/lib/permisos/actor";
import { sign_jsa } from "@/lib/permisos/jsa_acciones";

interface JsaDetailPageProps {
  params: Promise<{ permitId: string }>;
  searchParams: Promise<{ error?: string }>;
}

export default async function JsaDetailPage({ params, searchParams }: JsaDetailPageProps) {
  const { permitId } = await params;
  const { error } = await searchParams;
  const t = await get_translator();
  const locale = await get_locale();
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(permitId);
  const actor = await require_permit_actor();
  if (!permit || permit.fields.deletedAt || permit.permitTypeSlug !== jsaSlug || !can_access_permit(actor, permit)) notFound();
  const [canEdit, departments, events] = await Promise.all([
    can_edit_permit(actor, permit),
    repositories.organization.list_departments(),
    repositories.audit.list_events_by_entity("permisos_trabajo", permit.id),
  ]);
  const areaDepartment = departments.find((department) => department.id === permit.area?.departmentId);

  const steps = get_jsa_steps(permit);
  const participants = get_jsa_participants(permit);
  const removedParticipants = get_jsa_participants(permit, { includeRemoved: true }).filter((participant) => participant.removedAt);
  const selectedRisks = get_jsa_selected_risk_ids(permit);
  const selectedChecklists = String(permit.fields.checklists ?? "").split(",");
  const selectedEnvironmental = String(permit.fields.environmental ?? "").split(",");
  const maxRisk = Math.max(...steps.map((step) => step.risk));
  const maxLevel = get_risk_level(maxRisk);
  // Riesgo con el que queda el JSA: los pasos mitigados cuentan con su riesgo residual.
  const maxFinalRisk = Math.max(...steps.map(get_jsa_step_final_risk));
  const hasResidual = steps.some((step) => step.residual);
  const requiresPermit = jsaPermitQuestions.some(
    (question) => permit.fields[question.field] === "yes",
  );
  const permitType = find_permit_type(jsaSlug);
  const jsaPath = `/permisos-trabajo/${jsaSlug}`;
  const isSelfApproved = is_jsa_self_approved(permit);
  const isAuthor = actor.actorType === "EMPLEADO" && actor.actorId === permit.requestedByEmployeeNumber;
  // Los mensajes propios del JSA tienen prioridad sobre los generales de firma (p. ej. `order`).
  const errorMessage = is_message_key(es.jsa.detail.errors, error)
    ? t(`jsa.detail.errors.${error}`)
    : error === "self_approval_owner"
      ? t("jsa.detail.selfApprovalOwner")
      : is_message_key(es.signErrors, error)
        ? t(`signErrors.${error}`)
        : undefined;
  /** Explicación que se muestra al intentar firmar una aprobación antes de que se cumplan las firmas previas. */
  const blockedMessages: Record<string, string> = {
    operational_manager: t("jsa.detail.blockedOperationalManager"),
    hsea: t("jsa.detail.blockedHsea"),
  };

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: t("jsa.breadcrumb"), href: `/permisos-trabajo/${jsaSlug}` },
          { label: String(permit.fields.folio) },
        ]}
      />
      <PermitDetailHeader
        folio={String(permit.fields.folio)}
        typeName={t(`permits.types.${jsaSlug}.name`)}
        formCode={permitType?.formCode}
        status={permit.status}
      >
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {canEdit && (
            <a href={`${jsaPath}/nuevo?editar=${permit.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-brand-navy px-4 py-2 text-sm font-bold text-brand-navy hover:bg-neutral-light/40">
              {t("jsa.detail.edit")}
            </a>
          )}
          {actor.isAdmin === true && <DeletePermitButton permitId={permit.id} label={t("jsa.detail.delete")} />}
        </div>
        <p className="mb-5">
          <span className={`inline-block rounded px-2.5 py-1 text-sm font-bold ${maxLevel.className}`}>
            {t("jsa.detail.maxRisk", { risk: maxRisk, level: t(`jsa.riskLevels.${maxLevel.key}.label`) })}
          </span>
        </p>
        <p className="mb-5">
          <a
            href={`${jsaPath}/${permit.id}/pdf`}
            className="inline-flex min-h-11 items-center rounded-xl bg-brand-navy px-4 py-2 text-sm font-bold text-white hover:bg-brand-navy-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-cyan"
          >
            {t("jsa.detail.downloadPdf")}
          </a>
        </p>
        {errorMessage && <FormAlert>{errorMessage}</FormAlert>}
        {maxFinalRisk > 12 && (
          <p role="alert" className="mb-5 rounded-xl border border-red-800 bg-red-600 px-4 py-3 text-sm font-bold text-white">
            {t(`jsa.riskLevels.${maxLevel.key}.description`)}
          </p>
        )}
        <JsaUnacceptableRiskNotice steps={steps} />
      </PermitDetailHeader>

      <DetailCard
        items={[
          { label: t("jsa.detail.jobName"), value: String(permit.fields.jobName) },
          { label: t("jsa.detail.location"), value: String(permit.fields.location) },
          { label: t("jsa.detail.areaDepartment"), value: areaDepartment?.name ?? t("permits.notSpecified") },
          { label: t("jsa.detail.requesterUnit"), value: String(permit.fields.company) },
          { label: t("jsa.detail.dateTime"), value: `${String(permit.fields.date)} · ${String(permit.fields.time)}` },
          { label: t("jsa.detail.registeredBy"), value: permit.requestedByEmployeeNumber },
        ]}
      />

      <div className="mb-6">
        <SectionCard title={t("jsa.form.permitTitle")}>
          <p className="text-sm">
            {requiresPermit
              ? jsaPermitQuestions
                  .filter((question) => permit.fields[question.field] === "yes")
                  .map((question) => t(`jsa.permitQuestions.${question.field}`))
                  .join(", ")
              : t("jsa.detail.noPermitRequired")}
          </p>
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard title={t("jsa.analysis.title")}>
          <div className="overflow-x-auto rounded-xl border border-neutral-light">
            <table className={tableClass}>
              <caption className="sr-only">{t("jsa.analysis.title")}</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>{t("jsa.detail.tableNumber")}</th>
                  <th scope="col" className={thClass}>{t("jsa.detail.tableSteps")}</th>
                  <th scope="col" className={thClass}>{t("jsa.detail.tableHazard")}</th>
                  <th scope="col" className={thClass}>{t("jsa.detail.tableControls")}</th>
                  <th scope="col" className={thClass}>{t("jsa.detail.tableProbability")}</th>
                  <th scope="col" className={thClass}>{t("jsa.detail.tableSeverity")}</th>
                  <th scope="col" className={thClass}>{t("jsa.detail.tableRisk")}</th>
                  {hasResidual && <th scope="col" className={thClass}>{t("jsa.residual.tableResidual")}</th>}
                </tr>
              </thead>
              <tbody>
                {steps.map((step) => {
                  const level = get_risk_level(step.risk);
                  const levelLabel = t(`jsa.riskLevels.${level.key}.label`);
                  return (
                    <tr key={step.number}>
                      <td className={`${tdClass} font-bold`}>{step.number}</td>
                      <td className={tdClass}>{step.description}</td>
                      <td className={tdClass}>{step.hazards}</td>
                      <td className={tdClass}>{step.controls}</td>
                      <td className={tdClass}>
                        <span className={`inline-block rounded px-2 py-0.5 font-bold ${get_level_class(step.probability)}`}>
                          {step.probability}
                        </span>
                      </td>
                      <td className={tdClass}>
                        <span className={`inline-block rounded px-2 py-0.5 font-bold ${get_level_class(step.severity)}`}>
                          {step.severity}
                        </span>
                      </td>
                      <td className={tdClass}>
                        <span
                          title={levelLabel}
                          className={`inline-block whitespace-nowrap rounded px-2 py-0.5 font-bold ${level.className}`}
                        >
                          {step.risk} · {levelLabel}
                        </span>
                      </td>
                      {hasResidual && (
                        <td className={tdClass}>
                          <JsaResidualRiskCell step={step} />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      {selectedRisks.length > 0 && (
        <DisclosureCard title={t("jsa.detail.selectedRisks")}>
          <ul className="space-y-1 text-sm">
            {jsaHazards.flatMap((hazard) =>
              hazard.risks
                .filter((risk) => selectedRisks.includes(risk.id))
                .map((risk) => (
                  <li key={risk.id}>
                    <strong>{risk.id}</strong> {get_hazard_name(hazard, locale)}: {get_risk_text(risk, locale)}
                  </li>
                )),
            )}
          </ul>
        </DisclosureCard>
      )}

      <DetailCard
        items={[
          {
            label: t("jsa.detail.checklists"),
            value:
              jsaChecklists
                .filter((item) => selectedChecklists.includes(item.slug))
                .map((item) => t(`jsa.checklists.${item.slug}`))
                .join(", ") || t("jsa.detail.none"),
          },
          {
            label: t("jsa.detail.environmental"),
            value:
              [
                ...jsaEnvironmental
                  .filter((item) => selectedEnvironmental.includes(item.slug))
                  .map((item) => t(`jsa.environmental.${item.slug}`)),
                ...(permit.fields.environmentalOther ? [t("jsa.detail.otherValue", { value: String(permit.fields.environmentalOther) })] : []),
              ].join(", ") || t("jsa.detail.none"),
          },
        ]}
      />

      <div className="mb-6">
        <SectionCard
          title={t("jsa.detail.participantsTitle")}
          description={t("jsa.detail.participantsDescription")}
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((participant) => (
              <SignatureBox
                key={participant.position}
                action={sign_jsa}
                permit={permit}
                signatureKey={get_participant_key(participant.position)}
                label={`${participant.name} · ${participant.job} · ${participant.company}`}
                canSign
              />
            ))}
          </div>
          {removedParticipants.length > 0 && (
            <div className="mt-4 text-xs text-neutral-dark">
              <p className="font-bold">{t("jsa.detail.removedTitle")}</p>
              <ul className="mt-1 space-y-1">
                {removedParticipants.map((participant) => {
                  const signed = permit.signatures.some((signature) => signature.key === get_participant_key(participant.position));
                  return (
                    <li key={participant.position}>
                      {t("jsa.detail.removedItem", {
                        position: participant.position,
                        name: participant.name,
                        company: participant.company,
                        date: format_date_time(participant.removedAt ?? "", locale),
                      })}
                      {signed ? t("jsa.detail.hadSigned") : ""}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard title={t("jsa.detail.approvalsTitle")}>
          {permit.offline && (
            <p className="mb-3 rounded-lg border border-neutral-light bg-white px-3 py-2 text-sm text-brand-navy">
              <span className="mr-2 rounded-full bg-brand-navy px-2 py-0.5 text-xs font-bold text-white">{t("offline.detail.badge")}</span>
              {t("offline.detail.legend", {
                captured: format_date_time(permit.offline.capturedAt, locale),
                employee: permit.requestedByEmployeeNumber,
                synced: permit.offline.syncedAt ? format_date_time(permit.offline.syncedAt, locale) : "—",
                folio: permit.offline.provisionalFolio ?? "—",
              })}
              {permit.fields.certificationChangedAfterCapture === true && <span className="mt-1 block">{t("offline.detail.certificationChanged")}</span>}
            </p>
          )}
          {isSelfApproved && (
            <p className="mb-3 rounded-lg border border-brand-cyan bg-cyan-50/50 px-3 py-2 text-sm text-brand-navy">
              {t.rich("jsa.detail.selfApprovalNotice", { strong: (chunks) => <strong>{chunks}</strong> })}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            {jsaApprovalSignatures.map((item) => {
              const isSkipped = isSelfApproved && item.key !== "executor";
              const isSelfApproval = isSelfApproved && item.key === "executor";
              return (
                <SignatureBox
                  key={item.key}
                  action={sign_jsa}
                  permit={permit}
                  signatureKey={item.key}
                  label={t(`jsa.approvals.${item.key}.label`)}
                  description={isSkipped ? t("jsa.selfApprovalSkipped") : t(`jsa.approvals.${item.key}.help`) || undefined}
                  canSign={permit.status === "submitted" && (!isSelfApproval || isAuthor)}
                  disabled={isSkipped}
                  blockedMessage={
                    isSelfApproval ? (isAuthor ? t("jsa.detail.selfApprovalPending") : t("jsa.detail.selfApprovalOwner")) : blockedMessages[item.key]
                  }
                />
              );
            })}
          </div>
        </SectionCard>
      </div>

      <SectionCard title={t("jsa.detail.historyTitle")}>
        <ol className="space-y-2 border-l-2 border-neutral-light pl-4 text-sm">
          {events.map((event) => (
            <li key={event.id}>
              <span className="font-bold">{String(event.details.event ?? event.action)}</span>
              {event.details.key ? ` (${String(event.details.key)})` : ""}
              <span className="block text-xs text-neutral-dark">
                {format_date_time(event.occurredAt, locale)} · {event.actorId}
              </span>
            </li>
          ))}
        </ol>
      </SectionCard>
    </>
  );
}
