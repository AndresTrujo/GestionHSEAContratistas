import { DeletePermitButton } from "@/components/permisos/DeletePermitButton";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { notFound } from "next/navigation";
import {
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/administracion/estilos";
import { DetailCard } from "@/components/permisos/DetailCard";
import { ExecutorRowActions } from "@/components/permisos/ExecutorRowActions";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitDetailHeader } from "@/components/permisos/PermitDetailHeader";
import { SectionCard } from "@/components/permisos/SectionCard";
import { SignatureBox, format_date_time } from "@/components/permisos/SignatureBox";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import {
  confinedApprovalSignatures,
  confinedClosingSignature,
  confinedEquipment,
  confinedGases,
  confinedQuestions,
  confinedReadingCount,
  confinedRiskCategories,
  confinedSlug,
  get_confined_check_field,
  get_confined_executors,
  get_confined_valid_until,
  get_reading_count,
  get_reading_field,
  is_out_of_limits,
  is_reading_out_of_limits,
} from "@/config/espacios_confinados";
import type { Locale } from "@/config/idiomas";
import { es } from "@/config/mensajes/es";
import { permisosConfinadosStopCelularEs } from "@/config/mensajes/permisos_confinados_stop_celular";
import { find_permit_type, get_self_approval_role, is_approval_skipped, is_self_approved } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_locale, get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { can_access_permit, can_edit_permit, can_manage_executor_medical_evaluation, require_permit_actor } from "@/lib/permisos/actor";
import {
  record_confined_movement,
  record_confined_reading,
  sign_confined_permit,
} from "@/lib/permisos/espacios_confinados_acciones";

interface ConfinedDetailPageProps {
  params: Promise<{ permitId: string }>;
  searchParams: Promise<{ error?: string }>;
}

const confinedErrors = permisosConfinadosStopCelularEs.confined.detail.errors;
const evaluationMessages = permisosConfinadosStopCelularEs.confined.evaluation;
const answerMessages = permisosConfinadosStopCelularEs.confined.answers;

function format_time(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleTimeString(locale === "en" ? "en-US" : "es-MX", { hour: "2-digit", minute: "2-digit" });
}

export default async function ConfinedPermitDetailPage({
  params,
  searchParams,
}: ConfinedDetailPageProps) {
  const { permitId } = await params;
  const { error } = await searchParams;
  const t = await get_translator();
  const locale = await get_locale();
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(permitId);
  const actor = await require_permit_actor();
  if (!permit || permit.fields.deletedAt || permit.permitTypeSlug !== confinedSlug || !can_access_permit(actor, permit)) notFound();
  const canEdit = await can_edit_permit(actor, permit);
  const isSelfApproved = is_self_approved(permit);
  const selfApprovalRole = get_self_approval_role(confinedSlug);
  const isAuthor = actor.actorType === "EMPLEADO" && actor.actorId === permit.requestedByEmployeeNumber;
  const canManageExecutorMedicalEvaluation = can_manage_executor_medical_evaluation(actor);

  const events = await repositories.audit.list_events_by_entity("permisos_trabajo", permit.id);
  const executors = get_confined_executors(permit);
  const addedExecutorPositions = Array.from({ length: 100 }, (_, index) => index + 1).filter((position) => Boolean(permit.fields[`executorAddedAt_${position}`]) && !permit.fields[`executorRemovedAt_${position}`]);
  const validUntil = get_confined_valid_until(permit);
  const isExpired = validUntil !== null && validUntil.getTime() < Date.now();
  const isApproved = permit.status === "approved";
  const isClosed = permit.status === "closed";
  const readingCount = get_reading_count(permit);
  const latestOutOfLimits = is_reading_out_of_limits(permit, readingCount);
  const canOperate = isApproved && !isExpired;
  const permitType = find_permit_type(confinedSlug);
  const permitFields = permit.fields;
  const monitoring =
    permit.fields.monitoringMode === "permanent"
      ? t("confined.detail.monitoringPermanent")
      : t("confined.detail.monitoringPeriodic", { minutes: String(permit.fields.monitoringFrequency) });
  // Los mensajes propios del formato tienen prioridad sobre los generales de firma.
  const errorMessage = is_message_key(confinedErrors, error)
    ? t(`confined.detail.errors.${error}`)
    : is_message_key(es.signErrors, error)
      ? t(`signErrors.${error}`)
      : undefined;
  /** Respuesta SI / NO / N/A de la lista de verificación; "—" si no hay una válida. */
  function get_answer_label(value: unknown): string {
    const answer = String(value);
    return is_message_key(answerMessages, answer) ? t(`confined.answers.${answer}`) : "—";
  }
  /** Opciones marcadas de una categoría de riesgo, traducidas (lo guardado son los slugs). */
  function get_selected_risks(category: (typeof confinedRiskCategories)[number]): string {
    const slugs = String(permitFields[category.key] ?? "").split(",");
    return category.items
      .filter((item) => slugs.includes(item.slug))
      .map((item) => t(`confined.riskItems.${item.slug}`))
      .join(", ");
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: t("confined.breadcrumb"), href: `/permisos-trabajo/${confinedSlug}` },
          { label: String(permit.fields.folio) },
        ]}
      />
      <PermitDetailHeader
        folio={String(permit.fields.folio)}
        typeName={t(`permits.types.${confinedSlug}.name`)}
        formCode={permitType?.formCode}
        status={permit.status}
      >
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {canEdit && <a href={`/permisos-trabajo/${confinedSlug}/nuevo?editar=${permit.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-brand-navy px-4 py-2 text-sm font-bold text-brand-navy hover:bg-neutral-light/40">{t("confined.detail.edit")}</a>}
          {actor.isAdmin === true && <DeletePermitButton permitId={permit.id} />}
        </div>
        {errorMessage && <FormAlert>{errorMessage}</FormAlert>}
        {latestOutOfLimits && !isClosed && (
          <p role="alert" className="mb-5 rounded-xl border border-red-700 bg-red-700 px-4 py-3 text-sm font-bold text-white">
            {t("confined.detail.outOfLimitsAlert", { reading: readingCount })}
          </p>
        )}
        {validUntil && !isClosed && (
          <p
            className={`mb-5 rounded-xl border px-4 py-3 text-sm font-bold ${
              isExpired ? "border-red-300 bg-red-50 text-red-900" : "border-brand-green bg-green-50 text-green-900"
            }`}
          >
            {isExpired
              ? t("confined.detail.expiredOn", { date: format_date_time(validUntil.toISOString(), locale) })
              : t("confined.detail.validUntil", { date: format_date_time(validUntil.toISOString(), locale) })}
          </p>
        )}
      </PermitDetailHeader>

      <DetailCard
        items={[
          { label: t("confined.detail.company"), value: String(permit.fields.company) },
          { label: t("confined.detail.date"), value: String(permit.fields.date) },
          { label: t("confined.detail.workArea"), value: String(permit.fields.workArea) },
          { label: t("confined.detail.task"), value: String(permit.fields.task) },
          { label: t("confined.detail.spaceNumber"), value: String(permit.fields.spaceNumber) },
          { label: t("confined.detail.riskClassification"), value: t("confined.riskTypeValue", { type: String(permit.fields.riskType) }) },
          { label: t("confined.detail.location"), value: String(permit.fields.location) },
          { label: t("confined.detail.position"), value: String(permit.fields.position) },
          { label: t("confined.detail.schedule"), value: `${String(permit.fields.startTime)} – ${String(permit.fields.endTime)}` },
          {
            label: t("confined.detail.emergency"),
            value: `${String(permit.fields.emergencyContact)} · ${String(permit.fields.emergencyPhone)}`,
          },
          { label: t("confined.detail.registeredBy"), value: permit.requestedByEmployeeNumber },
        ]}
      />

      <div className="mb-6">
        <SectionCard title={t("confined.detail.executorsTitle")}>
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>{t("confined.detail.columnNumber")}</th>
                  <th scope="col" className={thClass}>{t("confined.detail.columnName")}</th>
                  <th scope="col" className={thClass}>{t("confined.detail.columnMedical")}</th>
                  {canManageExecutorMedicalEvaluation && <th scope="col" className={thClass}>{t("confined.detail.columnActions")}</th>}
                  <th scope="col" className={thClass}>{t("confined.detail.columnEntry")}</th>
                  <th scope="col" className={thClass}>{t("confined.detail.columnExit")}</th>
                </tr>
              </thead>
              <tbody>
                {executors.map((name, index) => {
                  const position = index + 1;
                  const storedEvaluation = permit.fields[`medical${position}`];
                  const evaluation = is_message_key(evaluationMessages, typeof storedEvaluation === "string" ? storedEvaluation : undefined)
                    ? (storedEvaluation as keyof typeof evaluationMessages)
                    : undefined;
                  const entryAt = permit.fields[`entry${position}At`];
                  const exitAt = permit.fields[`exit${position}At`];
                  return (
                    <tr key={position}>
                      <td className={tdClass}>{position}</td>
                      <td className={tdClass}>{name}{permit.fields[`executorRemovedAt_${position}`] && <span className="ml-2 text-xs font-bold text-red-700">{t("confined.detail.removed")}</span>}</td>
                      <td className={`${tdClass} font-bold ${evaluation === "unfit" ? "text-red-700" : ""}`}>
                        {evaluation === "unfit" && <span aria-hidden="true">✕ </span>}
                        {evaluation ? t(`confined.evaluation.${evaluation}`) : t("confined.detail.pending")}
                      </td>
                      {canManageExecutorMedicalEvaluation && <td className={tdClass}><ExecutorRowActions permitId={permit.id} position={position} evaluation={evaluation} canEvaluate canRemove={canEdit && !permit.fields[`executorRemovedAt_${position}`]} /></td>}
                      <td className={tdClass}>
                        {typeof entryAt === "string" ? (
                          format_time(entryAt, locale)
                        ) : canOperate && evaluation === "fit" ? (
                          <form action={record_confined_movement}>
                            <input type="hidden" name="permitId" value={permit.id} />
                            <input type="hidden" name="position" value={position} />
                            <SubmitButton name="kind" value="entry" className={secondaryButtonClass}>
                              {t("confined.detail.recordEntry")}
                            </SubmitButton>
                          </form>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className={tdClass}>
                        {typeof exitAt === "string" ? (
                          format_time(exitAt, locale)
                        ) : typeof entryAt === "string" && isApproved ? (
                          <form action={record_confined_movement}>
                            <input type="hidden" name="permitId" value={permit.id} />
                            <input type="hidden" name="position" value={position} />
                            <SubmitButton name="kind" value="exit" className={secondaryButtonClass}>
                              {t("confined.detail.recordExit")}
                            </SubmitButton>
                          </form>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard title={t("confined.detail.monitoringTitle")} description={monitoring}>
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>{t("confined.detail.columnGas")}</th>
                  <th scope="col" className={thClass}>{t("confined.detail.columnLimits")}</th>
                  {Array.from({ length: confinedReadingCount }, (_, index) => (
                    <th key={index} scope="col" className={thClass}>
                      {index === 0 ? t("confined.detail.initialReading") : t("confined.detail.reading", { number: index + 1 })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {confinedGases.map((gas) => (
                  <tr key={gas.key}>
                    <th scope="row" className={`${tdClass} font-normal`}>{t(`confined.gases.${gas.key}`)}</th>
                    <td className={tdClass}>{gas.limitLabel}</td>
                    {Array.from({ length: confinedReadingCount }, (_, index) => {
                      const value = permit.fields[get_reading_field(index + 1, gas.key)];
                      const outOfLimits =
                        typeof value === "number" && is_out_of_limits(gas.key, value);
                      return (
                        <td key={index} className={`${tdClass} ${outOfLimits ? "font-bold text-red-700" : ""}`}>
                          {outOfLimits && <span aria-hidden="true">⚠ </span>}
                          {typeof value === "number" ? `${value} ${gas.unit}` : "—"}
                          {outOfLimits && <span className="sr-only">{t("confined.detail.outOfLimitsSr")}</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canOperate && readingCount < confinedReadingCount && (
            <form
              action={record_confined_reading}
              className="mt-4 grid items-end gap-3 border-t border-neutral-light pt-4 sm:grid-cols-3 lg:grid-cols-5"
            >
              <input type="hidden" name="permitId" value={permit.id} />
              {confinedGases.map((gas) => (
                <div key={gas.key}>
                  <label htmlFor={`lectura-${gas.key}`} className={labelClass}>
                    {t(`confined.gases.${gas.key}`)}
                  </label>
                  <input
                    id={`lectura-${gas.key}`}
                    name={gas.key}
                    type="number"
                    min={0}
                    step="any"
                    required
                    className={inputClass}
                  />
                </div>
              ))}
              <SubmitButton className={primaryButtonClass} pendingLabel={t("confined.detail.recording")}>{t("confined.detail.recordReading", { number: readingCount + 1 })}</SubmitButton>
            </form>
          )}
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard title={t("confined.detail.risksTitle")}>
          <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {confinedRiskCategories.map((category) => (
              <div key={category.key}>
                <dt className="text-xs font-bold uppercase tracking-wide text-neutral-dark">{t(`confined.riskCategories.${category.key}`)}</dt>
                <dd className="mt-0.5 text-base">{get_selected_risks(category)}</dd>
              </div>
            ))}
          </dl>
        </SectionCard>
      </div>

      <details className="group mb-6 rounded-xl border border-neutral-light bg-white shadow-sm">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 py-3 hover:bg-neutral-light/15 [&::-webkit-details-marker]:hidden">
          <h2 className="text-2xl uppercase">{t("confined.detail.checklistTitle")}</h2>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-neutral-dark transition group-open:rotate-180 motion-reduce:transition-none">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>
        <ul className="divide-y divide-neutral-light/60 border-t border-neutral-light px-5 py-2 text-sm">
          {confinedQuestions.map((question) => {
            return (
              <li key={question.id} className="py-2">
                <div className="flex justify-between gap-4">
                  <span>
                    {question.id.slice(1)}. {t(`confined.questions.${question.id}`)}
                  </span>
                  <span className="shrink-0 font-bold">
                    {get_answer_label(permit.fields[get_confined_check_field(question.id)])}
                  </span>
                </div>
                {question.id === "q7" && (
                  <ul className="ml-4 mt-1 text-neutral-dark">
                    {confinedEquipment.map((item) => (
                      <li key={item.id} className="flex justify-between gap-4">
                        <span>{t(`confined.equipment.${item.id}`)}</span>
                        <span className="shrink-0 font-bold">
                          {get_answer_label(permit.fields[get_confined_check_field(item.id)])}
                        </span>
                      </li>
                    ))}
                    {[permit.fields.otherEquipment1, permit.fields.otherEquipment2]
                      .filter((value) => typeof value === "string" && value)
                      .map((value) => (
                        <li key={String(value)}>{t("confined.detail.otherValue", { value: String(value) })}</li>
                      ))}
                  </ul>
                )}
                {question.id === "q8" && permit.fields.ventilationTime && (
                  <p className="ml-4 text-neutral-dark">
                    {t("confined.detail.ventilation", {
                      time: String(permit.fields.ventilationTime),
                      changes: String(permit.fields.airChanges),
                    })}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </details>

      <div className="mb-6">
      {addedExecutorPositions.length > 0 && (
        <div className="mb-6">
          <SectionCard title={t("confined.detail.addedExecutorsTitle")}>
            <p className="mb-3 text-sm text-neutral-dark">{t("confined.detail.addedExecutorsDescription")}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {addedExecutorPositions.map((position) => (
                <SignatureBox
                  key={position}
                  action={sign_confined_permit}
                  permit={permit}
                  signatureKey={`executor_participant_${position}`}
                  label={String(permit.fields[`executor${position}`] ?? t("confined.detail.executorFallback", { position }))}
                  canSign
                />
              ))}
            </div>
          </SectionCard>
        </div>
      )}
        <SectionCard title={t("confined.detail.entryTitle")}>
          {isSelfApproved && (
            <p className="mb-3 rounded-lg border border-brand-cyan bg-cyan-50/50 px-3 py-2 text-sm text-brand-navy">
              {t.rich("fieldService.notice", { strong: (chunks) => <strong>{chunks}</strong> })}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {confinedApprovalSignatures.map((item) => {
              const isSkipped = is_approval_skipped(permit, item.key);
              const isSelfApproval = isSelfApproved && item.key === selfApprovalRole;
              return (
                <SignatureBox
                  key={item.key}
                  action={sign_confined_permit}
                  permit={permit}
                  signatureKey={item.key}
                  label={t(`confined.signatures.${item.key}`)}
                  description={isSkipped ? t("fieldService.skipped") : undefined}
                  canSign={permit.status === "submitted" && (!isSelfApproval || isAuthor)}
                  disabled={isSkipped}
                  blockedMessage={isSelfApproval && !isAuthor ? t("fieldService.owner") : undefined}
                />
              );
            })}
          </div>
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard
          title={t("confined.detail.closingTitle")}
          description={t("confined.detail.closingDescription")}
        >
          <div className="max-w-xs">
            <SignatureBox
              action={sign_confined_permit}
              permit={permit}
              signatureKey={confinedClosingSignature.key}
              label={t(`confined.signatures.${confinedClosingSignature.key}`)}
              canSign={isApproved}
            />
          </div>
        </SectionCard>
      </div>

      <SectionCard title={t("confined.detail.historyTitle")}>
        <ol className="space-y-2 border-l-2 border-neutral-light pl-4 text-sm">
          {events.map((event) => (
            <li key={event.id}>
              <span className="font-bold">{String(event.details.event ?? event.action)}</span>
              {event.details.key ? ` (${String(event.details.key)})` : ""}
              {event.details.outOfLimits ? t("confined.detail.historyOutOfLimits") : ""}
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
