import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { get_today_mx } from "@/lib/data/identidad";
import { primaryButtonClass } from "@/components/administracion/estilos";
import { ExecutorFields } from "@/components/permisos/ExecutorFields";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitAreaField } from "@/components/permisos/PermitAreaField";
import { PermitField } from "@/components/permisos/PermitField";
import { RequesterUnitField } from "@/components/permisos/RequesterUnitField";
import { SectionCard } from "@/components/permisos/SectionCard";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  checklistAnswerLabels,
  get_checklist_field,
  hotWorkActivities,
  hotWorkChecklist,
  hotWorkMaxExecutors,
  hotWorkSlug,
  hotWorkValidityHours,
  get_executors,
} from "@/config/trabajos_calientes";
import type { ChecklistAnswer } from "@/config/trabajos_calientes";
import { find_permit_type } from "@/config/tipos_permiso";
import { can_access_permit, can_edit_permit, require_permit_actor } from "@/lib/permisos/actor";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { load_executor_options } from "@/lib/permisos/ejecutantes";
import { es } from "@/config/mensajes/es";
import { get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { create_hot_work_permit } from "@/lib/permisos/trabajos_calientes_acciones";
import { update_hot_work_permit } from "@/lib/permisos/edicion_permisos_acciones";

/** Respuestas de la lista (SI / NO / N/A), en el orden del formato; su texto se traduce en `hotWork.answers`. */
const checklistAnswers = Object.keys(checklistAnswerLabels) as ChecklistAnswer[];

interface NewHotWorkPageProps {
  searchParams: Promise<{ error?: string; editar?: string }>;
}

export default async function NewHotWorkPermitPage({
  searchParams,
}: NewHotWorkPageProps) {
  const { error, editar } = await searchParams;
  const t = await get_translator();
  const actor = await require_permit_actor();
  const editingPermit = editar ? await get_repositories().permits.get_by_id(editar) : null;
  if (editar && (!editingPermit || editingPermit.permitTypeSlug !== hotWorkSlug || !can_access_permit(actor, editingPermit) || !(await can_edit_permit(actor, editingPermit)))) notFound();
  const existingExecutors = editingPermit ? get_executors(editingPermit) : [];
  const executorOffset = editingPermit ? Math.max(0, ...Object.entries(editingPermit.fields).flatMap(([key, value]) => { const match = /^executor(\d+)$/.exec(key); return match && typeof value === "string" && value.trim() ? [Number(match[1])] : []; })) : 0;
  const executorOptions = await load_executor_options(actor);
  const today = get_today_mx();
  const permitType = find_permit_type(hotWorkSlug);
  // Errores de ejecutantes y de participantes (antes `executorErrorMessages`); `incomplete` es propio del formulario.
  const executorError = is_message_key(es.executors.errors, error)
    ? t(`executors.errors.${error}`)
    : is_message_key(es.participantErrors, error)
      ? t(`participantErrors.${error}`)
      : undefined;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: t("hotWork.breadcrumb"), href: `/permisos-trabajo/${hotWorkSlug}` },
          { label: editingPermit ? t("hotWork.form.editBreadcrumb", { folio: String(editingPermit.fields.folio) }) : t("hotWork.form.newBreadcrumb") },
        ]}
      />
      <PageHeader
        title={editingPermit ? t("hotWork.form.editTitle", { folio: String(editingPermit.fields.folio) }) : t("hotWork.form.title")}
        eyebrow={
          permitType && (
            <span className="rounded-full bg-neutral-light/40 px-2.5 py-0.5 text-xs font-bold text-brand-navy">{permitType.formCode}</span>
          )
        }
        subtitle={t("hotWork.form.subtitle", { hours: hotWorkValidityHours })}
      />

      {error === "incomplete" && <FormAlert>{t("hotWork.form.errorIncomplete")}</FormAlert>}
      {executorError && <FormAlert>{executorError}</FormAlert>}

      <form action={editingPermit ? update_hot_work_permit : create_hot_work_permit} className="space-y-6">
        {editingPermit && <input type="hidden" name="permitId" value={editingPermit.id} />}
        <SectionCard step={1} title={t("hotWork.form.generalTitle")} description={t("hotWork.form.generalDescription")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <PermitAreaField initialArea={editingPermit?.area ?? null} />
            <RequesterUnitField name="department" initialValue={editingPermit ? String(editingPermit.fields.department ?? "") : undefined} />
            <PermitField label={t("hotWork.form.date")} name="date" type="date" defaultValue={String(editingPermit?.fields.date ?? today)} />
            <PermitField label={t("hotWork.form.workArea")} name="workArea" defaultValue={String(editingPermit?.fields.workArea ?? "")} />
            <PermitField label={t("hotWork.form.requesterName")} name="requesterName" defaultValue={String(editingPermit?.fields.requesterName ?? "")} />
            <PermitField label={t("hotWork.form.requesterPosition")} name="requesterPosition" defaultValue={String(editingPermit?.fields.requesterPosition ?? "")} />
            <PermitField label={t("hotWork.form.description")} name="description" rows={3} wide defaultValue={String(editingPermit?.fields.description ?? "")} />
          </div>
        </SectionCard>

        <SectionCard step={2} title={t("hotWork.form.executorsTitle")} description={t("hotWork.form.executorsDescription")}>
          {editingPermit && <div className="mb-4 rounded-xl border border-neutral-light p-4"><p className="mb-2 text-sm font-bold text-brand-navy">{t("executors.currentTitle")}</p><ol className="list-decimal pl-5 text-sm">{existingExecutors.map((name, index) => <li key={index}>{name}</li>)}</ol></div>}
          {editingPermit && <p className="mb-3 text-sm text-neutral-dark">{t("executors.currentHint")}</p>}
          <ExecutorFields options={executorOptions} maxExecutors={hotWorkMaxExecutors} requiredWorkType={"CALIENTES"} startPosition={executorOffset} initialProviderId={editingPermit?.providerId ?? null} requireExecutor={!editingPermit} />
        </SectionCard>

        <SectionCard step={3} title={t("hotWork.form.activitiesTitle")} description={t("hotWork.form.activitiesDescription")}>
          <fieldset className="mb-5">
            <legend className="sr-only">{t("hotWork.form.activitiesLegend")}</legend>
            <div className="flex flex-wrap gap-3">
              {hotWorkActivities.map((activity) => (
                <label
                  key={activity.slug}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 text-sm sm:min-h-10"
                >
                  <input type="checkbox" name="activities" value={activity.slug} defaultChecked={String(editingPermit?.fields.activities ?? "").split(",").includes(activity.slug)} className="h-4 w-4" />
                  {t(`hotWork.activities.${activity.slug}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <PermitField label={t("hotWork.form.startTime")} name="startTime" type="time" defaultValue={String(editingPermit?.fields.startTime ?? "")} />
            <PermitField label={t("hotWork.form.endTime")} name="endTime" type="time" defaultValue={String(editingPermit?.fields.endTime ?? "")} />
          </div>
          <label className="mt-5 flex items-start gap-3 rounded-xl border border-neutral-light p-4 text-sm">
            <input type="checkbox" name="requiresTfsWorkSignature" defaultChecked={editingPermit?.fields.requiresTfsWorkSignature !== false} className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <span className="block font-bold text-brand-navy">{t("hotWork.form.tfsSignatureQuestion")}</span>
              <span className="mt-1 block text-neutral-dark">{t("hotWork.form.tfsSignatureHint")}</span>
            </span>
          </label>
        </SectionCard>

        <SectionCard
          step={4}
          title={t("hotWork.form.checklistTitle")}
          description={t("hotWork.form.checklistDescription")}
        >
          <div className="space-y-4">
            {hotWorkChecklist.map((group) => (
              <fieldset key={group.title} className="rounded-xl border border-neutral-light p-4">
                <legend className="px-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t(`hotWork.checklistGroups.${group.items[0].number}`)}</legend>
                <ul className="divide-y divide-neutral-light/60">
                  {group.items.map((item) => (
                    <li key={item.number} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                      <span className="flex-1 basis-64">
                        {item.number}. {t(`hotWork.checklist.${item.number}`)}
                      </span>
                      <span className="flex gap-2">
                        {checklistAnswers.map((value) => (
                          <label
                            key={value}
                            className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 has-[:checked]:border-brand-navy has-[:checked]:bg-brand-navy has-[:checked]:text-white sm:min-h-10"
                          >
                            <input type="radio" name={get_checklist_field(item.number)} value={value} required defaultChecked={editingPermit?.fields[get_checklist_field(item.number)] === value} className="h-4 w-4" />
                            {t(`hotWork.answers.${value}`)}
                          </label>
                        ))}
                      </span>
                    </li>
                  ))}
                </ul>
              </fieldset>
            ))}
          </div>
        </SectionCard>

        <p className="rounded-xl border border-neutral-light bg-neutral-light/20 px-4 py-3 text-sm">
          {t("hotWork.form.declaration")}
        </p>

        <SubmitButton className={`${primaryButtonClass} px-8`} pendingLabel={editingPermit ? t("hotWork.form.saving") : t("hotWork.form.creating")}>
          {editingPermit ? t("hotWork.form.save") : t("hotWork.form.create")}
        </SubmitButton>
      </form>
    </>
  );
}
