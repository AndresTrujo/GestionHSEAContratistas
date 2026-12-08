import { DeletePermitButton } from "@/components/permisos/DeletePermitButton";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { notFound } from "next/navigation";
import { primaryButtonClass, secondaryButtonClass } from "@/components/administracion/estilos";
import { DetailCard } from "@/components/permisos/DetailCard";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitDetailHeader } from "@/components/permisos/PermitDetailHeader";
import { SectionCard } from "@/components/permisos/SectionCard";
import { SignatureBox, format_date_time } from "@/components/permisos/SignatureBox";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import {
  checklistAnswerLabels,
  get_checklist_field,
  get_executors,
  hotWorkActivities,
  hotWorkChecklist,
  get_valid_until,
  get_verification_key,
  hotWorkApprovalSignatures,
  hotWorkSlug,
  hotWorkVerificationCount,
} from "@/config/trabajos_calientes";
import type { ChecklistAnswer } from "@/config/trabajos_calientes";
import { es } from "@/config/mensajes/es";
import { find_permit_type, get_self_approval_role, is_approval_skipped, is_self_approved } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_locale, get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { can_access_permit, can_edit_permit, require_permit_actor } from "@/lib/permisos/actor";
import {
  register_post_inspection,
  sign_hot_work_permit,
} from "@/lib/permisos/trabajos_calientes_acciones";

interface HotWorkDetailPageProps {
  params: Promise<{ permitId: string }>;
  searchParams: Promise<{ error?: string }>;
}

function is_checklist_answer(value: string): value is ChecklistAnswer {
  return Object.hasOwn(checklistAnswerLabels, value);
}

export default async function HotWorkPermitDetailPage({
  params,
  searchParams,
}: HotWorkDetailPageProps) {
  const { permitId } = await params;
  const { error } = await searchParams;
  const t = await get_translator();
  const locale = await get_locale();
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(permitId);
  const actor = await require_permit_actor();
  if (!permit || permit.fields.deletedAt || permit.permitTypeSlug !== hotWorkSlug || !can_access_permit(actor, permit)) notFound();
  const canEdit = await can_edit_permit(actor, permit);

  const events = await repositories.audit.list_events_by_entity("permisos_trabajo", permit.id);
  const executors = get_executors(permit);
  const addedExecutorPositions = Array.from({ length: 100 }, (_, index) => index + 1).filter((position) => Boolean(permit.fields[`executorAddedAt_${position}`]) && !permit.fields[`executorRemovedAt_${position}`]);
  const validUntil = get_valid_until(permit);
  const isExpired = validUntil !== null && validUntil.getTime() < Date.now();
  const isClosed = permit.status === "closed";
  const canSignApproval = permit.status === "submitted";
  const isSelfApproved = is_self_approved(permit);
  const selfApprovalRole = get_self_approval_role(hotWorkSlug);
  const isAuthor = actor.actorType === "EMPLEADO" && actor.actorId === permit.requestedByEmployeeNumber;
  const canSignVerification = permit.status === "approved" && !isExpired;
  const canInspect = permit.status === "approved";
  const permitType = find_permit_type(hotWorkSlug);
  // Los mensajes propios del formato tienen prioridad sobre los generales de firma (p. ej. `order`).
  const errorMessage = is_message_key(es.hotWork.detail.errors, error)
    ? t(`hotWork.detail.errors.${error}`)
    : is_message_key(es.signErrors, error)
      ? t(`signErrors.${error}`)
      : undefined;
  const selectedActivities = String(permit.fields.activities ?? "").split(",");
  const activityLabels = hotWorkActivities
    .filter((activity) => selectedActivities.includes(activity.slug))
    .map((activity) => t(`hotWork.activities.${activity.slug}`));

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: t("hotWork.breadcrumb"), href: `/permisos-trabajo/${hotWorkSlug}` },
          { label: String(permit.fields.folio) },
        ]}
      />
      <PermitDetailHeader
        folio={String(permit.fields.folio)}
        typeName={t(`permits.types.${hotWorkSlug}.name`)}
        formCode={permitType?.formCode}
        status={permit.status}
      >
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {canEdit && <a href={`/permisos-trabajo/${hotWorkSlug}/nuevo?editar=${permit.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-brand-navy px-4 py-2 text-sm font-bold text-brand-navy hover:bg-neutral-light/40">{t("hotWork.detail.edit")}</a>}
          {actor.isAdmin === true && <DeletePermitButton permitId={permit.id} label={t("hotWork.detail.delete")} />}
        </div>
        {errorMessage && <FormAlert>{errorMessage}</FormAlert>}
        {validUntil && !isClosed && (
          <p
            className={`mb-5 rounded-xl border px-4 py-3 text-sm font-bold ${
              isExpired ? "border-red-300 bg-red-50 text-red-900" : "border-brand-green bg-green-50 text-green-900"
            }`}
          >
            {t(isExpired ? "hotWork.detail.expiredAt" : "hotWork.detail.validUntil", {
              date: format_date_time(validUntil.toISOString(), locale),
            })}
          </p>
        )}
      </PermitDetailHeader>

      <DetailCard
        items={[
          { label: t("hotWork.detail.department"), value: String(permit.fields.department) },
          { label: t("hotWork.detail.date"), value: String(permit.fields.date) },
          { label: t("hotWork.detail.workArea"), value: String(permit.fields.workArea) },
          {
            label: t("hotWork.detail.requester"),
            value: (
              <>
                {String(permit.fields.requesterName)} · {String(permit.fields.requesterPosition)}{" "}
                <span className="text-sm text-neutral-dark">
                  {t("hotWork.detail.registeredBy", { employee: permit.requestedByEmployeeNumber })}
                </span>
              </>
            ),
          },
          { label: t("hotWork.detail.description"), value: String(permit.fields.description), wide: true },
          { label: t("hotWork.detail.executors"), value: executors.join(", ") },
          { label: t("hotWork.detail.activities"), value: activityLabels.join(", ") },
          { label: t("hotWork.detail.startTime"), value: String(permit.fields.startTime) },
          { label: t("hotWork.detail.endTime"), value: String(permit.fields.endTime) },
        ]}
      />

      <details className="group mb-6 rounded-xl border border-neutral-light bg-white shadow-sm">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-5 py-3 hover:bg-neutral-light/15 [&::-webkit-details-marker]:hidden">
          <h2 className="text-2xl uppercase">{t("hotWork.detail.checklistTitle")}</h2>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-neutral-dark transition group-open:rotate-180 motion-reduce:transition-none">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>
        <div className="space-y-4 border-t border-neutral-light px-5 py-4">
          {hotWorkChecklist.map((group) => (
            <div key={group.title}>
              <h3 className="text-sm font-bold uppercase tracking-wide text-neutral-dark">{t(`hotWork.checklistGroups.${group.items[0].number}`)}</h3>
              <ul className="divide-y divide-neutral-light/60 text-sm">
                {group.items.map((item) => {
                  const answer = String(permit.fields[get_checklist_field(item.number)]);
                  return (
                    <li key={item.number} className="flex justify-between gap-4 py-2">
                      <span>
                        {item.number}. {t(`hotWork.checklist.${item.number}`)}
                      </span>
                      <span className="shrink-0 font-bold">{is_checklist_answer(answer) ? t(`hotWork.answers.${answer}`) : "—"}</span>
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
                  action={sign_hot_work_permit}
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
        <SectionCard title={t("hotWork.detail.approvalsTitle")} description={t("hotWork.detail.approvalsDescription")}>
          {isSelfApproved && (
            <p className="mb-3 rounded-lg border border-brand-cyan bg-cyan-50/50 px-3 py-2 text-sm text-brand-navy">
              {t.rich("fieldService.notice", { strong: (chunks) => <strong>{chunks}</strong> })}
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {hotWorkApprovalSignatures.map((item) => {
              const isSkipped = is_approval_skipped(permit, item.key);
              const isSelfApproval = isSelfApproved && item.key === selfApprovalRole;
              return (
                <SignatureBox
                  key={item.key}
                  action={sign_hot_work_permit}
                  permit={permit}
                  signatureKey={item.key}
                  label={t(`hotWork.approvals.${item.key}`)}
                  description={isSkipped ? t("fieldService.skipped") : undefined}
                  canSign={canSignApproval && (!isSelfApproval || isAuthor)}
                  disabled={isSkipped || (item.key === "tfs_executor" && permit.fields.requiresTfsWorkSignature === false)}
                  blockedMessage={isSelfApproval && !isAuthor ? t("fieldService.owner") : undefined}
                />
              );
            })}
          </div>
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard title={t("hotWork.detail.verificationsTitle")} description={t("hotWork.detail.verificationsDescription")}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: hotWorkVerificationCount }, (_, index) => (
              <SignatureBox
                action={sign_hot_work_permit}
                key={index}
                permit={permit}
                signatureKey={get_verification_key(index + 1)}
                label={t("hotWork.detail.verification", { number: index + 1 })}
                canSign={canSignVerification}
              />
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard title={t("hotWork.detail.inspectionTitle")}>
          <p className="mb-3 text-sm">
            {t("hotWork.detail.inspectionQuestion")}
          </p>
          {permit.fields.postInspectionDone === null ? (
            canInspect ? (
              <form action={register_post_inspection} className="flex flex-wrap gap-3">
                <input type="hidden" name="permitId" value={permit.id} />
                <SubmitButton name="result" value="yes" className={primaryButtonClass}>
                  {t("hotWork.detail.inspectionYes")}
                </SubmitButton>
                <SubmitButton name="result" value="no" className={secondaryButtonClass}>
                  {t("hotWork.detail.inspectionNo")}
                </SubmitButton>
              </form>
            ) : (
              <p className="text-sm text-neutral-dark">{t("hotWork.detail.inspectionUnavailable")}</p>
            )
          ) : (
            <p className="text-sm font-bold">
              {t("hotWork.detail.inspectionResult", {
                done: permit.fields.postInspectionDone ? "yes" : "no",
                name: String(permit.fields.postInspectionBy),
                date: format_date_time(String(permit.fields.postInspectionAt), locale),
              })}
              {!permit.fields.postInspectionDone && !isClosed && t("hotWork.detail.inspectionRetry")}
            </p>
          )}
        </SectionCard>
      </div>

      <SectionCard title={t("hotWork.detail.historyTitle")}>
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
