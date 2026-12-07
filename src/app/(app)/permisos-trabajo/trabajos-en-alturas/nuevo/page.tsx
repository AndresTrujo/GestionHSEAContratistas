import { notFound } from "next/navigation";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { get_today_mx } from "@/lib/data/identidad";
import { inputClass, primaryButtonClass } from "@/components/administracion/estilos";
import { ExecutorFields } from "@/components/permisos/ExecutorFields";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitAreaField } from "@/components/permisos/PermitAreaField";
import { PermitField } from "@/components/permisos/PermitField";
import { RequesterUnitField } from "@/components/permisos/RequesterUnitField";
import { SectionCard } from "@/components/permisos/SectionCard";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  get_heights_checklist_field,
  heightsAnswerLabels,
  heightsChecklist,
  heightsPpeOptions,
  heightsMaxExecutors,
  heightsSlug,
  get_heights_executors,
} from "@/config/trabajos_alturas";
import type { HeightsAnswer } from "@/config/trabajos_alturas";
import { find_permit_type } from "@/config/tipos_permiso";
import { can_access_permit, can_edit_permit, require_permit_actor } from "@/lib/permisos/actor";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { load_executor_options } from "@/lib/permisos/ejecutantes";
import { es } from "@/config/mensajes/es";
import { get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { create_heights_permit } from "@/lib/permisos/trabajos_alturas_acciones";
import { update_heights_permit } from "@/lib/permisos/edicion_permisos_acciones";

/** Respuestas de la lista (SI / NO), en el orden del formato; su texto se traduce en `heights.answers`. */
const heightsAnswers = Object.keys(heightsAnswerLabels) as HeightsAnswer[];

interface NewHeightsPageProps {
  searchParams: Promise<{ error?: string; editar?: string }>;
}

export default async function NewHeightsPermitPage({
  searchParams,
}: NewHeightsPageProps) {
  const { error, editar } = await searchParams;
  const t = await get_translator();
  const actor = await require_permit_actor();
  const editingPermit = editar ? await get_repositories().permits.get_by_id(editar) : null;
  if (editar && (!editingPermit || editingPermit.permitTypeSlug !== heightsSlug || !can_access_permit(actor, editingPermit) || !(await can_edit_permit(actor, editingPermit)))) notFound();
  const existingExecutors = editingPermit ? get_heights_executors(editingPermit) : [];
  const executorOffset = editingPermit ? Math.max(0, ...Object.entries(editingPermit.fields).flatMap(([key, value]) => { const match = /^executor(\d+)$/.exec(key); return match && typeof value === "string" && value.trim() ? [Number(match[1])] : []; })) : 0;
  const executorOptions = await load_executor_options(actor);
  const today = get_today_mx();
  const permitType = find_permit_type(heightsSlug);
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
          { label: t("heights.breadcrumb"), href: `/permisos-trabajo/${heightsSlug}` },
          { label: editingPermit ? t("heights.form.editBreadcrumb", { folio: String(editingPermit.fields.folio) }) : t("heights.form.newBreadcrumb") },
        ]}
      />
      <PageHeader
        title={editingPermit ? t("heights.form.editTitle", { folio: String(editingPermit.fields.folio) }) : t("heights.form.title")}
        eyebrow={
          permitType && (
            <span className="rounded-full bg-neutral-light/40 px-2.5 py-0.5 text-xs font-bold text-brand-navy">{permitType.formCode}</span>
          )
        }
        subtitle={t("heights.form.subtitle")}
      />

      {error === "incomplete" && <FormAlert>{t("heights.form.errorIncomplete")}</FormAlert>}
      {executorError && <FormAlert>{executorError}</FormAlert>}

      <form action={editingPermit ? update_heights_permit : create_heights_permit} className="space-y-6">
        {editingPermit && <input type="hidden" name="permitId" value={editingPermit.id} />}
        <SectionCard step={1} title={t("heights.form.generalTitle")} description={t("heights.form.generalDescription")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <PermitAreaField initialArea={editingPermit?.area ?? null} />
            <RequesterUnitField name="department" initialValue={editingPermit ? String(editingPermit.fields.department ?? "") : undefined} />
            <PermitField label={t("heights.form.date")} name="date" type="date" defaultValue={String(editingPermit?.fields.date ?? today)} />
            <PermitField label={t("heights.form.workArea")} name="workArea" defaultValue={String(editingPermit?.fields.workArea ?? "")} />
            <PermitField label={t("heights.form.description")} name="description" rows={3} wide defaultValue={String(editingPermit?.fields.description ?? "")} />
          </div>
        </SectionCard>

        <SectionCard
          step={2}
          title={t("heights.form.executorsTitle")}
          description={t("heights.form.executorsDescription")}
        >
          {editingPermit && <div className="mb-4 rounded-xl border border-neutral-light p-4"><p className="mb-2 text-sm font-bold text-brand-navy">{t("executors.currentTitle")}</p><ol className="list-decimal pl-5 text-sm">{existingExecutors.map((name, index) => <li key={index}>{name}</li>)}</ol></div>}
          {editingPermit && <p className="mb-3 text-sm text-neutral-dark">{t("executors.currentHint")}</p>}
          <ExecutorFields options={executorOptions} maxExecutors={heightsMaxExecutors} requiredWorkType={"ALTURAS"} startPosition={executorOffset} initialProviderId={editingPermit?.providerId ?? null} requireExecutor={!editingPermit} />
        </SectionCard>

        <SectionCard step={3} title={t("heights.form.scheduleTitle")} description={t("heights.form.scheduleDescription")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <PermitField label={t("heights.form.startTime")} name="startTime" type="time" defaultValue={String(editingPermit?.fields.startTime ?? "")} />
            <PermitField label={t("heights.form.endTime")} name="endTime" type="time" defaultValue={String(editingPermit?.fields.endTime ?? "")} />
          </div>
        </SectionCard>

        <SectionCard
          step={4}
          title={t("heights.form.checklistTitle")}
          description={t("heights.form.checklistDescription")}
        >
          <div className="space-y-4">
            {heightsChecklist.map((group) => (
              <fieldset key={group.title} className="rounded-xl border border-neutral-light p-4">
                <legend className="px-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t(`heights.checklistGroups.${group.items[0].id}`)}</legend>
                <ul className="divide-y divide-neutral-light/60">
                  {group.items.map((item) => (
                    <li key={item.id} className="py-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="flex-1 basis-64">
                          {item.id}. {t(`heights.checklist.${item.id}`)}
                        </span>
                        <span className="flex gap-2">
                          {heightsAnswers.map((value) => (
                            <label
                              key={value}
                              className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 has-[:checked]:border-brand-navy has-[:checked]:bg-brand-navy has-[:checked]:text-white sm:min-h-10"
                            >
                              <input
                                type="radio"
                                name={get_heights_checklist_field(item.id)}
                                value={value}
                                required
                                defaultChecked={editingPermit?.fields[get_heights_checklist_field(item.id)] === value}
                                className="h-4 w-4"
                              />
                              {t(`heights.answers.${value}`)}
                            </label>
                          ))}
                        </span>
                      </div>
                      {item.id === "2" && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          {heightsPpeOptions.map((option) => (
                            <label
                              key={option.slug}
                              className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 sm:min-h-10"
                            >
                              <input type="checkbox" name="ppe" value={option.slug} defaultChecked={String(editingPermit?.fields.ppe ?? "").split(",").includes(option.slug)} className="h-4 w-4" />
                              {t(`heights.ppe.${option.slug}`)}
                            </label>
                          ))}
                          <input
                            name="ppeOther"
                            defaultValue={String(editingPermit?.fields.ppeOther ?? "")}
                            placeholder={t("heights.form.ppeOther")}
                            aria-label={t("heights.form.ppeOtherAria")}
                            className={`${inputClass} sm:max-w-48`}
                          />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </fieldset>
            ))}
          </div>
        </SectionCard>

        <p className="rounded-xl border border-neutral-light bg-neutral-light/20 px-4 py-3 text-sm">
          {t("heights.form.declaration")}
        </p>

        <SubmitButton className={`${primaryButtonClass} px-8`} pendingLabel={editingPermit ? t("heights.form.saving") : t("heights.form.creating")}>
          {editingPermit ? t("heights.form.save") : t("heights.form.create")}
        </SubmitButton>
      </form>
    </>
  );
}
