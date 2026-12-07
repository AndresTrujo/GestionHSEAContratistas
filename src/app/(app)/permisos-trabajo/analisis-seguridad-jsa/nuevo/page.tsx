import { inputClass, labelClass, primaryButtonClass } from "@/components/administracion/estilos";
import { notFound } from "next/navigation";
import { FormAlert } from "@/components/permisos/FormAlert";
import { JsaAnalysis } from "@/components/permisos/JsaAnalysis";
import { JsaForm, JsaSubmitButton } from "@/components/permisos/JsaForm";
import { ExistingParticipantsList } from "@/components/permisos/ExistingParticipantsList";
import { ParticipantFields } from "@/components/permisos/ParticipantFields";
import { PermitAreaField } from "@/components/permisos/PermitAreaField";
import { PermitField } from "@/components/permisos/PermitField";
import { RequesterUnitField } from "@/components/permisos/RequesterUnitField";
import { SectionCard } from "@/components/permisos/SectionCard";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  get_level_class,
  get_risk_level,
  get_jsa_participants,
  get_participant_key,
  jsaChecklists,
  jsaEnvironmental,
  jsaMaxParticipants,
  jsaPermitQuestions,
  jsaProbabilityLevels,
  jsaSeverityLevels,
  jsaSlug,
} from "@/config/jsa";
import { find_permit_type } from "@/config/tipos_permiso";
import { can_access_permit, can_edit_permit, can_remove_jsa_participants, require_permit_actor } from "@/lib/permisos/actor";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_time_mx, get_today_mx } from "@/lib/data/identidad";
import { executorErrorMessages, load_executor_options } from "@/lib/permisos/ejecutantes";
import { pick_message } from "@/config/idiomas";
import { get_translator } from "@/lib/idioma/idioma";
import { es } from "@/config/mensajes/es";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { check_jsa_certifications, create_jsa, update_jsa } from "@/lib/permisos/jsa_acciones";

interface NewJsaPageProps {
  searchParams: Promise<{ error?: string; editar?: string }>;
}

const optionClass =
  "flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 text-sm has-[:checked]:border-brand-navy has-[:checked]:bg-brand-navy has-[:checked]:text-white sm:min-h-10";

export default async function NewJsaPage({ searchParams }: NewJsaPageProps) {
  const { error, editar } = await searchParams;
  const t = await get_translator();
  const actor = await require_permit_actor();
  const editingPermit = editar ? await get_repositories().permits.get_by_id(editar) : null;
  if (editar && (!editingPermit || editingPermit.permitTypeSlug !== jsaSlug || !can_access_permit(actor, editingPermit) || !(await can_edit_permit(actor, editingPermit)))) notFound();
  const executorOptions = await load_executor_options(actor);
  const participantOptions = editingPermit?.providerId
    ? { ...executorOptions, fixedProviderId: Number(editingPermit.providerId) }
    : executorOptions;
  const existingParticipants = editingPermit ? get_jsa_participants(editingPermit) : [];
  // Las posiciones dadas de baja no se reutilizan, así que el desplazamiento las incluye.
  const participantOffset = editingPermit ? Math.max(0, ...get_jsa_participants(editingPermit, { includeRemoved: true }).map((item) => item.position)) : 0;
  const now = new Date();
  const today = get_today_mx();
  const currentTime = get_time_mx(now);
  const permitType = find_permit_type(jsaSlug);
  // Errores de participantes y de contratista (`executor_*`); cualquier otro código conocido queda en español.
  const participantError = error === "certifications"
    ? t("jsa.form.errorCertifications")
    : is_message_key(es.participantErrors, error)
      ? t(`participantErrors.${error}`)
      : is_message_key(es.executors.errors, error)
        ? t(`executors.errors.${error}`)
        : pick_message(executorErrorMessages, error);

  const legend = (
    <div className="mt-5 grid gap-3 text-xs lg:grid-cols-3">
      <div>
        <h3 className="mb-1 text-sm font-bold uppercase text-brand-navy">{t("jsa.form.legendProbability")}</h3>
        {jsaProbabilityLevels.map((level) => (
          <p key={level.value} className={`mb-1 rounded px-2 py-1 ${get_level_class(level.value)}`}>
            <strong>
              {level.value} · {t(`jsa.probability.${level.value}.label`)}:
            </strong>{" "}
            {t(`jsa.probability.${level.value}.description`)}
          </p>
        ))}
      </div>
      <div>
        <h3 className="mb-1 text-sm font-bold uppercase text-brand-navy">{t("jsa.form.legendSeverity")}</h3>
        {jsaSeverityLevels.map((level) => (
          <p key={level.value} className={`mb-1 rounded px-2 py-1 ${get_level_class(level.value)}`}>
            <strong>
              {level.value} · {t(`jsa.severity.${level.value}.label`)}:
            </strong>{" "}
            {t(`jsa.severity.${level.value}.description`)}
          </p>
        ))}
      </div>
      <div>
        <h3 className="mb-1 text-sm font-bold uppercase text-brand-navy">{t("jsa.form.legendRisk")}</h3>
        {[4, 8, 12, 16].map((risk) => {
          const level = get_risk_level(risk);
          return (
            <p key={risk} className={`mb-1 rounded px-2 py-1 ${level.className}`}>
              <strong>
                {risk === 4 ? "R ≤ 4" : risk === 8 ? "5 – 8" : risk === 12 ? "9 – 12" : "R > 12"} · {t(`jsa.riskLevels.${level.key}.label`)}:
              </strong>{" "}
              {t(`jsa.riskLevels.${level.key}.description`)}
            </p>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: t("jsa.breadcrumb"), href: `/permisos-trabajo/${jsaSlug}` },
          { label: editingPermit ? t("jsa.form.editBreadcrumb", { folio: String(editingPermit.fields.folio) }) : t("jsa.newBreadcrumb") },
        ]}
      />
      <PageHeader
        title={editingPermit ? t("jsa.form.editTitle", { folio: String(editingPermit.fields.folio) }) : t("jsa.title")}
        eyebrow={
          permitType && (
            <span className="rounded-full bg-neutral-light/40 px-2.5 py-0.5 text-xs font-bold text-brand-navy">{permitType.formCode}</span>
          )
        }
        subtitle={t("jsa.form.subtitle")}
      />

      {error === "incomplete" && (
        <FormAlert>
          {editingPermit ? t("jsa.form.errorIncompleteEdit") : t("jsa.form.errorIncompleteNew")}
        </FormAlert>
      )}
      {participantError && <FormAlert>{participantError}</FormAlert>}

      <JsaForm create_action={editingPermit ? update_jsa : create_jsa} check_action={check_jsa_certifications} className="space-y-6">
        {editingPermit && <input type="hidden" name="permitId" value={editingPermit.id} />}
        <SectionCard step={1} title={t("jsa.form.generalTitle")} description={t("jsa.form.generalDescription")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <PermitAreaField initialArea={editingPermit?.area ?? null} />
            <PermitField label={t("jsa.form.jobName")} name="jobName" defaultValue={String(editingPermit?.fields.jobName ?? "")} />
            <PermitField label={t("jsa.form.location")} name="location" defaultValue={String(editingPermit?.fields.location ?? "")} />
            <RequesterUnitField name="company" initialValue={editingPermit ? String(editingPermit.fields.company ?? "") : undefined} />
            <PermitField label={t("jsa.form.date")} name="date" type="date" defaultValue={String(editingPermit?.fields.date ?? today)} />
            <PermitField label={t("jsa.form.time")} name="time" type="time" defaultValue={String(editingPermit?.fields.time ?? currentTime)} />
          </div>
        </SectionCard>

        <SectionCard
          step={2}
          title={t("jsa.form.permitTitle")}
          description={t("jsa.form.permitDescription")}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {jsaPermitQuestions.map((question) => (
              <fieldset key={question.field} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-light p-3">
                <legend className="sr-only">{t(`jsa.permitQuestions.${question.field}`)}</legend>
                <span aria-hidden="true" className="flex-1 basis-40 text-sm font-bold text-brand-navy">
                  {t(`jsa.permitQuestions.${question.field}`)}
                </span>
                <span className="flex gap-2">
                  <label className={optionClass}>
                    <input type="radio" name={question.field} value="yes" required defaultChecked={editingPermit?.fields[question.field] === "yes"} className="h-4 w-4" /> {t("jsa.form.yes")}
                  </label>
                  <label className={optionClass}>
                    <input type="radio" name={question.field} value="no" required defaultChecked={editingPermit?.fields[question.field] === "no"} className="h-4 w-4" /> {t("jsa.form.no")}
                  </label>
                </span>
              </fieldset>
            ))}
          </div>
        </SectionCard>

        <JsaAnalysis legend={legend} initialPermit={editingPermit} />

        <SectionCard
          step={5}
          title={t("jsa.form.checklistsTitle")}
          description={t("jsa.form.checklistsDescription")}
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <fieldset className="rounded-xl border border-neutral-light p-4">
              <legend className="px-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">
                {t("jsa.form.checklistsLegend")}
              </legend>
              {jsaChecklists.map((item) => (
                <label key={item.slug} className="flex min-h-11 items-center gap-2 text-sm sm:min-h-10">
                  <input type="checkbox" name="checklists" value={item.slug} defaultChecked={String(editingPermit?.fields.checklists ?? "").split(",").includes(item.slug)} className="h-4 w-4" />
                  {t(`jsa.checklists.${item.slug}`)}
                </label>
              ))}
            </fieldset>
            <fieldset className="rounded-xl border border-neutral-light p-4">
              <legend className="px-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t("jsa.form.environmentalLegend")}</legend>
              <p className="mb-1 text-xs text-neutral-dark">{t("jsa.form.environmentalHint")}</p>
              {jsaEnvironmental.map((item) => (
                <label key={item.slug} className="flex min-h-11 items-center gap-2 text-sm sm:min-h-10">
                  <input type="checkbox" name="environmental" value={item.slug} defaultChecked={String(editingPermit?.fields.environmental ?? "").split(",").includes(item.slug)} className="h-4 w-4" />
                  {t(`jsa.environmental.${item.slug}`)}
                </label>
              ))}
              <label htmlFor="campo-environmentalOther" className={`${labelClass} mt-2`}>
                {t("jsa.form.other")}
              </label>
              <input id="campo-environmentalOther" name="environmentalOther" defaultValue={String(editingPermit?.fields.environmentalOther ?? "")} placeholder={t("jsa.form.other")} className={inputClass} />
            </fieldset>
          </div>
        </SectionCard>

        <SectionCard
          step={6}
          title={t("jsa.form.participantsTitle")}
          description={t("jsa.form.participantsDescription")}
        >
          {editingPermit && existingParticipants.length > 0 && (
            <ExistingParticipantsList
              canRemove={can_remove_jsa_participants(actor)}
              participants={existingParticipants.map((participant) => ({
                position: participant.position,
                name: participant.name,
                job: participant.job,
                company: participant.company,
                signed: editingPermit.signatures.some((signature) => signature.key === get_participant_key(participant.position)),
              }))}
            />
          )}
          <p className="mb-3 text-sm text-neutral-dark">{editingPermit ? t("jsa.form.participantsEditHint") : t("jsa.form.participantsDescription")}</p>
          <ParticipantFields options={participantOptions} maxParticipants={jsaMaxParticipants} startPosition={participantOffset} initialProviderId={editingPermit?.providerId ?? null} requireParticipant={!editingPermit} canRemoveParticipants={can_remove_jsa_participants(actor)} />
        </SectionCard>

        <JsaSubmitButton className={`${primaryButtonClass} px-8`} pendingLabel={editingPermit ? t("jsa.form.saving") : t("jsa.form.creating")}>
          {editingPermit ? t("jsa.form.save") : t("jsa.form.create")}
        </JsaSubmitButton>
      </JsaForm>
    </>
  );
}
