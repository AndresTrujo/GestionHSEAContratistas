import { DeletePermitButton } from "@/components/permisos/DeletePermitButton";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { notFound } from "next/navigation";
import { inputClass, labelClass, primaryButtonClass, tableClass, tdClass, thClass } from "@/components/administracion/estilos";
import { DetailCard } from "@/components/permisos/DetailCard";
import { ExecutorRowActions } from "@/components/permisos/ExecutorRowActions";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitDetailHeader } from "@/components/permisos/PermitDetailHeader";
import { SectionCard } from "@/components/permisos/SectionCard";
import { SignatureBox, format_date_time } from "@/components/permisos/SignatureBox";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import {
  find_heights_signature,
  get_heights_checklist_field,
  get_heights_executors,
  get_heights_verification_key,
  heightsAnswerLabels,
  heightsApprovalSignatures,
  heightsChecklist,
  heightsMaxExtensionHours,
  heightsPpeOptions,
  heightsRevalidationHour,
  heightsSlug,
  heightsVerificationCount,
  is_valid_today,
  medicalEvaluationLabels,
  needs_revalidation,
} from "@/config/trabajos_alturas";
import type { HeightsAnswer, MedicalEvaluation } from "@/config/trabajos_alturas";
import { es } from "@/config/mensajes/es";
import { find_permit_type, get_self_approval_role, is_approval_skipped, is_self_approved } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_locale, get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { can_access_permit, can_edit_permit, can_manage_executor_medical_evaluation, require_permit_actor } from "@/lib/permisos/actor";
import {
  close_heights_permit,
  sign_heights_permit,
} from "@/lib/permisos/trabajos_alturas_acciones";

interface HeightsDetailPageProps {
  params: Promise<{ permitId: string }>;
  searchParams: Promise<{ error?: string }>;
}

const warningClass = "mb-5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-bold text-red-900";

function is_heights_answer(value: string): value is HeightsAnswer {
  return Object.hasOwn(heightsAnswerLabels, value);
}

function is_medical_evaluation(value: unknown): value is MedicalEvaluation {
  return typeof value === "string" && Object.hasOwn(medicalEvaluationLabels, value);
}

export default async function HeightsPermitDetailPage({
  params,
  searchParams,
}: HeightsDetailPageProps) {
  const { permitId } = await params;
  const { error } = await searchParams;
  const t = await get_translator();
  const locale = await get_locale();
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(permitId);
  const actor = await require_permit_actor();
  if (!permit || permit.fields.deletedAt || permit.permitTypeSlug !== heightsSlug || !can_access_permit(actor, permit)) notFound();
  const canEdit = await can_edit_permit(actor, permit);
  const canManageExecutorMedicalEvaluation = can_manage_executor_medical_evaluation(actor);

  const events = await repositories.audit.list_events_by_entity("permisos_trabajo", permit.id);
  const executors = get_heights_executors(permit);
  const addedExecutorPositions = Array.from({ length: 100 }, (_, index) => index + 1).filter((position) => Boolean(permit.fields[`executorAddedAt_${position}`]) && !permit.fields[`executorRemovedAt_${position}`]);
  const validToday = is_valid_today(permit);
  const isClosed = permit.status === "closed";
  const isApproved = permit.status === "approved";
  const canSignApproval = permit.status === "submitted";
  const isSelfApproved = is_self_approved(permit);
  const selfApprovalRole = get_self_approval_role(heightsSlug);
  const isAuthor = actor.actorType === "EMPLEADO" && actor.actorId === permit.requestedByEmployeeNumber;
  const canSignDuringWork = isApproved && validToday;
  const extension = find_heights_signature(permit, "extension");
  const permitType = find_permit_type(heightsSlug);
  // Los mensajes propios del formato tienen prioridad sobre los generales de firma (p. ej. `order`).
  const errorMessage = error === "extension"
    ? t("heights.detail.errors.extension", { max: heightsMaxExtensionHours })
    : is_message_key(es.heights.detail.errors, error)
      ? t(`heights.detail.errors.${error}`)
      : is_message_key(es.signErrors, error)
        ? t(`signErrors.${error}`)
        : undefined;
  // EPP elegido (traducido) más el "Otro" que se haya escrito, que se muestra tal cual.
  const selectedPpe = String(permit.fields.ppe ?? "").split(",");
  const ppeLabels: string[] = heightsPpeOptions
    .filter((option) => selectedPpe.includes(option.slug))
    .map((option) => t(`heights.ppe.${option.slug}`));
  if (typeof permit.fields.ppeOther === "string" && permit.fields.ppeOther) ppeLabels.push(permit.fields.ppeOther);

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: t("heights.breadcrumb"), href: `/permisos-trabajo/${heightsSlug}` },
          { label: String(permit.fields.folio) },
        ]}
      />
      <PermitDetailHeader
        folio={String(permit.fields.folio)}
        typeName={t(`permits.types.${heightsSlug}.name`)}
        formCode={permitType?.formCode}
        status={permit.status}
      >
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {canEdit && <a href={`/permisos-trabajo/${heightsSlug}/nuevo?editar=${permit.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-brand-navy px-4 py-2 text-sm font-bold text-brand-navy hover:bg-neutral-light/40">{t("heights.detail.edit")}</a>}
          {actor.isAdmin === true && <DeletePermitButton permitId={permit.id} label={t("heights.detail.delete")} />}
        </div>
        {errorMessage && <FormAlert>{errorMessage}</FormAlert>}
        {!isClosed && !validToday && (
          <p className={warningClass}>
            {t("heights.detail.notValidToday", { date: String(permit.fields.date) })}
          </p>
        )}
        {isApproved && needs_revalidation(permit, new Date()) && (
          <p className={warningClass}>
            {t("heights.detail.revalidationWarning", { hour: heightsRevalidationHour, max: heightsMaxExtensionHours })}
          </p>
        )}
      </PermitDetailHeader>

      <DetailCard
        items={[
          { label: t("heights.detail.department"), value: String(permit.fields.department) },
          { label: t("heights.detail.date"), value: String(permit.fields.date) },
          { label: t("heights.detail.workArea"), value: String(permit.fields.workArea) },
          { label: t("heights.detail.registeredBy"), value: permit.requestedByEmployeeNumber },
          { label: t("heights.detail.description"), value: String(permit.fields.description), wide: true },
          { label: t("heights.detail.startTime"), value: String(permit.fields.startTime) },
          { label: t("heights.detail.endTime"), value: String(permit.fields.endTime) },
        ]}
      />

      <div className="mb-6">
        <SectionCard title={t("heights.detail.executorsTitle")}>
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>#</th>
                  <th scope="col" className={thClass}>{t("heights.detail.tableName")}</th>
                  <th scope="col" className={thClass}>{t("heights.detail.tableMedical")}</th>
                  {canManageExecutorMedicalEvaluation && <th scope="col" className={thClass}>{t("heights.detail.tableActions")}</th>}
                </tr>
              </thead>
              <tbody>
                {executors.map((name, index) => {
                  const position = index + 1;
                  const rawEvaluation = permit.fields[`medical${position}`];
                  const evaluation = is_medical_evaluation(rawEvaluation) ? rawEvaluation : undefined;
                  return (
                    <tr key={index}>
                      <td className={tdClass}>{position}</td>
                      <td className={tdClass}>{name}{permit.fields[`executorRemovedAt_${position}`] && <span className="ml-2 text-xs font-bold text-red-700">{t("heights.detail.removed")}</span>}</td>
                      <td className={`${tdClass} font-bold ${evaluation === "unfit" ? "text-red-700" : ""}`}>
                        {evaluation === "unfit" && <span aria-hidden="true">✕ </span>}
                        {evaluation ? t(`heights.medical.${evaluation}`) : t("heights.detail.medicalPending")}
                      </td>
                      {canManageExecutorMedicalEvaluation && <td className={tdClass}><ExecutorRowActions permitId={permit.id} position={position} evaluation={evaluation} canEvaluate canRemove={canEdit && !permit.fields[`executorRemovedAt_${position}`]} /></td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      <details className="group mb-6 rounded-xl border border-neutral-light bg-white shadow-sm">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 py-3 hover:bg-neutral-light/15 [&::-webkit-details-marker]:hidden">
          <h2 className="text-2xl uppercase">{t("heights.detail.checklistTitle")}</h2>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-neutral-dark transition group-open:rotate-180 motion-reduce:transition-none">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>
        <div className="space-y-4 border-t border-neutral-light px-5 py-4">
          {heightsChecklist.map((group) => (
            <div key={group.title}>
              <h3 className="text-sm font-bold uppercase tracking-wide text-neutral-dark">{t(`heights.checklistGroups.${group.items[0].id}`)}</h3>
              <ul className="divide-y divide-neutral-light/60 text-sm">
                {group.items.map((item) => {
                  const answer = String(permit.fields[get_heights_checklist_field(item.id)]);
                  return (
                    <li key={item.id} className="flex justify-between gap-4 py-2">
                      <span>
                        {item.id}. {t(`heights.checklist.${item.id}`)}
                        {item.id === "2" && ppeLabels.length > 0 && (
                          <span className="block text-neutral-dark">
                            {ppeLabels.join(", ")}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 font-bold">
                        {is_heights_answer(answer) ? t(`heights.answers.${answer}`) : "—"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </details>

      {addedExecutorPositions.length > 0 && (
        <div className="mb-6">
          <SectionCard title={t("executors.addedTitle")}>
            <p className="mb-3 text-sm text-neutral-dark">{t("executors.addedDescription")}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {addedExecutorPositions.map((position) => (
                <SignatureBox
                  key={position}
                  action={sign_heights_permit}
                  permit={permit}
                  signatureKey={`executor_participant_${position}`}
                  label={String(permit.fields[`executor${position}`] ?? t("executors.executor", { position }))}
                  canSign
                />
              ))}
            </div>
          </SectionCard>
        </div>
      )}
      <div className="mb-6">
        <SectionCard title={t("heights.detail.approvalsTitle")}>
          {isSelfApproved && (
            <p className="mb-3 rounded-lg border border-brand-cyan bg-cyan-50/50 px-3 py-2 text-sm text-brand-navy">
              {t.rich("fieldService.notice", { strong: (chunks) => <strong>{chunks}</strong> })}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {heightsApprovalSignatures.map((item) => {
              const isSkipped = is_approval_skipped(permit, item.key);
              const isSelfApproval = isSelfApproved && item.key === selfApprovalRole;
              return (
                <SignatureBox
                  key={item.key}
                  action={sign_heights_permit}
                  permit={permit}
                  signatureKey={item.key}
                  label={t(`heights.approvals.${item.key}`)}
                  description={isSkipped ? t("fieldService.skipped") : undefined}
                  canSign={canSignApproval && (!isSelfApproval || isAuthor)}
                  disabled={isSkipped}
                  blockedMessage={isSelfApproval && !isAuthor ? t("fieldService.owner") : undefined}
                />
              );
            })}
          </div>
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard title={t("heights.detail.revalidationTitle", { hour: heightsRevalidationHour })}>
          {extension ? (
            <p className="mb-3 text-sm font-bold">
              {t("heights.detail.extensionDone", {
                hours: String(permit.fields.extensionHours),
                from: String(permit.fields.extensionFrom),
                to: String(permit.fields.extensionTo),
              })}
            </p>
          ) : (
            <p className="mb-3 text-sm text-neutral-dark">
              {t("heights.detail.extensionHint", { hour: heightsRevalidationHour, max: heightsMaxExtensionHours })}
            </p>
          )}
          <div className="max-w-xs">
            <SignatureBox
              action={sign_heights_permit}
              permit={permit}
              signatureKey="extension"
              label={t("heights.detail.extensionSigner")}
              buttonLabel={t("heights.detail.revalidate")}
              canSign={canSignDuringWork}
              modalFields={
                <div className="mb-3 grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <label htmlFor="extensionHours" className={labelClass}>{t("heights.detail.extensionHours")}</label>
                    <input
                      id="extensionHours"
                      name="extensionHours"
                      type="number"
                      min={1}
                      max={heightsMaxExtensionHours}
                      required
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="extensionFrom" className={labelClass}>{t("heights.detail.extensionFrom")}</label>
                    <input id="extensionFrom" name="extensionFrom" type="time" required className={inputClass} />
                  </div>
                  <div>
                    <label htmlFor="extensionTo" className={labelClass}>{t("heights.detail.extensionTo")}</label>
                    <input id="extensionTo" name="extensionTo" type="time" required className={inputClass} />
                  </div>
                </div>
              }
            />
          </div>
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard title={t("heights.detail.verificationsTitle")}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: heightsVerificationCount }, (_, index) => (
              <SignatureBox
                key={index}
                action={sign_heights_permit}
                permit={permit}
                signatureKey={get_heights_verification_key(index + 1)}
                label={t("heights.detail.verification", { number: index + 1 })}
                canSign={canSignDuringWork}
              />
            ))}
          </div>
        </SectionCard>
      </div>

      {(isClosed || isApproved) && (
        <div className="mb-6">
          <SectionCard title={t("heights.detail.closeTitle")}>
            {isClosed ? (
              <p className="text-sm font-bold">
                {t("heights.detail.closedBy", {
                  name: String(permit.fields.closedBy),
                  date: format_date_time(String(permit.fields.closedAt), locale),
                })}
              </p>
            ) : (
              <form action={close_heights_permit}>
                <input type="hidden" name="permitId" value={permit.id} />
                <SubmitButton className={primaryButtonClass} pendingLabel={t("heights.detail.closing")}>{t("heights.detail.close")}</SubmitButton>
              </form>
            )}
          </SectionCard>
        </div>
      )}

      <SectionCard title={t("heights.detail.historyTitle")}>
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
