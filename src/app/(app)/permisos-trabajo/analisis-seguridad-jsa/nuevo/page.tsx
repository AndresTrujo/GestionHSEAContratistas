import { primaryButtonClass } from "@/components/administracion/estilos";
import { notFound } from "next/navigation";
import { FormAlert } from "@/components/permisos/FormAlert";
import { JsaAnalysis } from "@/components/permisos/JsaAnalysis";
import { JsaForm, JsaSubmitButton } from "@/components/permisos/JsaForm";
import { JsaChecklistsSection, JsaLegend, JsaPermitQuestions } from "@/components/permisos/JsaSecciones";
import { ExistingParticipantsList } from "@/components/permisos/ExistingParticipantsList";
import { ParticipantFields } from "@/components/permisos/ParticipantFields";
import { PermitAreaField } from "@/components/permisos/PermitAreaField";
import { PermitField } from "@/components/permisos/PermitField";
import { RequesterUnitField } from "@/components/permisos/RequesterUnitField";
import { SectionCard } from "@/components/permisos/SectionCard";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { get_jsa_participants, get_participant_key, jsaMaxParticipants, jsaSlug } from "@/config/jsa";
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
      {error === "unmitigatedRisk" && <FormAlert>{t("jsa.residual.errorUnmitigated")}</FormAlert>}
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

        <JsaPermitQuestions editingPermit={editingPermit} />

        <JsaAnalysis legend={<JsaLegend />} initialPermit={editingPermit} />

        <JsaChecklistsSection editingPermit={editingPermit} />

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
