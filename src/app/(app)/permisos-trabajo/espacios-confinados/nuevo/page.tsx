import { SubmitButton } from "@/components/ui/SubmitButton";
import { get_today_mx } from "@/lib/data/identidad";
import { notFound } from "next/navigation";
import { inputClass, labelClass, primaryButtonClass } from "@/components/administracion/estilos";
import { ExecutorFields } from "@/components/permisos/ExecutorFields";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitAreaField } from "@/components/permisos/PermitAreaField";
import { PermitField } from "@/components/permisos/PermitField";
import { RequesterUnitField } from "@/components/permisos/RequesterUnitField";
import { SectionCard } from "@/components/permisos/SectionCard";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { checklistAnswerLabels, type ChecklistAnswer } from "@/config/trabajos_calientes";
import {
  confinedEquipment,
  confinedGases,
  confinedMaxExecutors,
  confinedQuestions,
  confinedRiskCategories,
  confinedSlug,
  confinedValidityHours,
  get_confined_check_field,
  get_confined_executors,
  get_reading_field,
} from "@/config/espacios_confinados";
import { find_permit_type } from "@/config/tipos_permiso";
import { es } from "@/config/mensajes/es";
import { get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { can_access_permit, can_edit_permit, require_permit_actor } from "@/lib/permisos/actor";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { executorErrorMessages, load_executor_options } from "@/lib/permisos/ejecutantes";
import { create_confined_permit } from "@/lib/permisos/espacios_confinados_acciones";
import { update_confined_permit } from "@/lib/permisos/edicion_permisos_acciones";

interface NewConfinedPageProps {
  searchParams: Promise<{ error?: string; editar?: string }>;
}

const optionClass =
  "flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 has-[:checked]:border-brand-navy has-[:checked]:bg-brand-navy has-[:checked]:text-white sm:min-h-10";

/** Campo numérico de lectura de gases (admite decimales y no negativos). */
function GasField({ label, name, defaultValue, disabled = false }: { label: string; name: string; defaultValue?: string; disabled?: boolean }) {
  const id = `campo-${name}`;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input id={id} name={name} type="number" min={0} step="any" required defaultValue={defaultValue} disabled={disabled} className={inputClass} />
    </div>
  );
}

/** Respuestas SI / NO / N/A (los valores guardados no cambian; solo se traduce la etiqueta). */
const answerValues = Object.keys(checklistAnswerLabels) as ChecklistAnswer[];

function AnswerRadios({ name, defaultValue, labels }: { name: string; defaultValue?: string; labels: Record<ChecklistAnswer, string> }) {
  return (
    <span className="flex gap-2">
      {answerValues.map((value) => (
        <label key={value} className={optionClass}>
          <input type="radio" name={name} value={value} required defaultChecked={defaultValue === value} className="h-4 w-4" />
          {labels[value]}
        </label>
      ))}
    </span>
  );
}

export default async function NewConfinedPermitPage({
  searchParams,
}: NewConfinedPageProps) {
  const { error, editar } = await searchParams;
  const t = await get_translator();
  const actor = await require_permit_actor();
  const editingPermit = editar ? await get_repositories().permits.get_by_id(editar) : null;
  if (editar && (!editingPermit || editingPermit.permitTypeSlug !== confinedSlug || !can_access_permit(actor, editingPermit) || !(await can_edit_permit(actor, editingPermit)))) notFound();
  const existingExecutors = editingPermit ? get_confined_executors(editingPermit) : [];
  const executorOffset = editingPermit ? Math.max(0, ...Object.entries(editingPermit.fields).flatMap(([key, value]) => { const match = /^executor(\d+)$/.exec(key); return match && typeof value === "string" && value.trim() ? [Number(match[1])] : []; })) : 0;
  const executorOptions = await load_executor_options(actor);
  const today = get_today_mx();
  const permitType = find_permit_type(confinedSlug);
  const answerLabels: Record<ChecklistAnswer, string> = {
    yes: t("confined.answers.yes"),
    no: t("confined.answers.no"),
    na: t("confined.answers.na"),
  };
  // Errores de participantes y de contratista (`executor_*`); cualquier otro código conocido queda en español.
  const executorErrorMessage = is_message_key(es.participantErrors, error)
    ? t(`participantErrors.${error}`)
    : is_message_key(es.executors.errors, error)
      ? t(`executors.errors.${error}`)
      : error
        ? executorErrorMessages[error]
        : undefined;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: t("confined.breadcrumb"), href: `/permisos-trabajo/${confinedSlug}` },
          {
            label: editingPermit
              ? t("confined.form.editBreadcrumb", { folio: String(editingPermit.fields.folio) })
              : t("confined.form.newBreadcrumb"),
          },
        ]}
      />
      <PageHeader
        title={
          editingPermit
            ? t("confined.form.editTitle", { folio: String(editingPermit.fields.folio) })
            : t(`permits.types.${confinedSlug}.name`)
        }
        eyebrow={
          permitType && (
            <span className="rounded-full bg-neutral-light/40 px-2.5 py-0.5 text-xs font-bold text-brand-navy">{permitType.formCode}</span>
          )
        }
        subtitle={t("confined.form.subtitle", { hours: confinedValidityHours })}
      />

      {error === "incomplete" && <FormAlert>{t("confined.form.errorIncomplete")}</FormAlert>}
      {executorErrorMessage && <FormAlert>{executorErrorMessage}</FormAlert>}

      <form action={editingPermit ? update_confined_permit : create_confined_permit} className="space-y-6">
        {editingPermit && <input type="hidden" name="permitId" value={editingPermit.id} />}
        <SectionCard step={1} title={t("confined.form.generalTitle")} description={t("confined.form.generalDescription")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <PermitAreaField initialArea={editingPermit?.area ?? null} />
            <RequesterUnitField name="company" initialValue={editingPermit ? String(editingPermit.fields.company ?? "") : undefined} />
            <PermitField label={t("confined.form.date")} name="date" type="date" defaultValue={String(editingPermit?.fields.date ?? today)} />
            <PermitField label={t("confined.form.workArea")} name="workArea" defaultValue={String(editingPermit?.fields.workArea ?? "")} />
            <PermitField label={t("confined.form.task")} name="task" defaultValue={String(editingPermit?.fields.task ?? "")} />
          </div>
        </SectionCard>

        <SectionCard step={2} title={t("confined.form.spaceTitle")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <PermitField label={t("confined.form.spaceNumber")} name="spaceNumber" defaultValue={String(editingPermit?.fields.spaceNumber ?? "")} />
            <fieldset>
              <legend className={labelClass}>{t("confined.form.riskClassification")}</legend>
              <div className="flex gap-2">
                <label className={optionClass}>
                  <input type="radio" name="riskType" value="I" required defaultChecked={editingPermit?.fields.riskType === "I"} className="h-4 w-4" /> {t("confined.riskTypeValue", { type: "I" })}
                </label>
                <label className={optionClass}>
                  <input type="radio" name="riskType" value="II" required defaultChecked={editingPermit?.fields.riskType === "II"} className="h-4 w-4" /> {t("confined.riskTypeValue", { type: "II" })}
                </label>
              </div>
            </fieldset>
            <PermitField label={t("confined.form.location")} name="location" defaultValue={String(editingPermit?.fields.location ?? "")} />
            <PermitField label={t("confined.form.position")} name="position" defaultValue={String(editingPermit?.fields.position ?? "")} />
          </div>
        </SectionCard>

        <SectionCard
          step={3}
          title={t("confined.form.executorsTitle")}
          description={t("confined.form.executorsDescription")}
        >
          {editingPermit && <div className="mb-4 rounded-xl border border-neutral-light p-4"><p className="mb-2 text-sm font-bold text-brand-navy">{t("confined.form.currentExecutors")}</p><ol className="list-decimal pl-5 text-sm">{existingExecutors.map((name, index) => <li key={index}>{name}</li>)}</ol></div>}
          {editingPermit && <p className="mb-3 text-sm text-neutral-dark">{t("confined.form.currentExecutorsHint")}</p>}
          <ExecutorFields options={executorOptions} maxExecutors={confinedMaxExecutors} requiredWorkType={"CONFINADOS"} startPosition={executorOffset} initialProviderId={editingPermit?.providerId ?? null} requireExecutor={!editingPermit} />
        </SectionCard>

        <SectionCard step={4} title={t("confined.form.scheduleTitle")} description={t("confined.form.scheduleDescription")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <PermitField label={t("confined.form.startTime")} name="startTime" type="time" defaultValue={String(editingPermit?.fields.startTime ?? "")} />
            <PermitField label={t("confined.form.endTime")} name="endTime" type="time" defaultValue={String(editingPermit?.fields.endTime ?? "")} />
            <PermitField label={t("confined.form.emergencyContact")} name="emergencyContact" defaultValue={String(editingPermit?.fields.emergencyContact ?? "")} />
            <PermitField label={t("confined.form.emergencyPhone")} name="emergencyPhone" type="tel" defaultValue={String(editingPermit?.fields.emergencyPhone ?? "")} />
          </div>
        </SectionCard>

        <SectionCard
          step={5}
          title={t("confined.form.monitoringTitle")}
          description={t("confined.form.monitoringDescription")}
        >
          <div className="mb-5 grid gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className={labelClass}>{t("confined.form.monitoringMode")}</legend>
              <div className="flex flex-wrap gap-2">
                <label className={optionClass}>
                  <input type="radio" name="monitoringMode" value="permanent" required defaultChecked={editingPermit?.fields.monitoringMode === "permanent"} className="h-4 w-4" />
                  {t("confined.form.permanent")}
                </label>
                <label className={optionClass}>
                  <input type="radio" name="monitoringMode" value="periodic" required defaultChecked={editingPermit?.fields.monitoringMode === "periodic"} className="h-4 w-4" />
                  {t("confined.form.periodic")}
                </label>
              </div>
            </fieldset>
            <div>
              <label htmlFor="campo-monitoringFrequency" className={labelClass}>
                {t("confined.form.frequency")}
              </label>
              <input id="campo-monitoringFrequency" name="monitoringFrequency" type="number" min={1} defaultValue={String(editingPermit?.fields.monitoringFrequency ?? "")} className={inputClass} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {confinedGases.map((gas) => (
              <GasField key={gas.key} label={`${t(`confined.gases.${gas.key}`)} · ${gas.limitLabel}`} name={`initial_${gas.key}`} defaultValue={editingPermit ? String(editingPermit.fields[get_reading_field(1, gas.key)] ?? "") : undefined} disabled={Boolean(editingPermit)} />
            ))}
          </div>
        </SectionCard>

        <SectionCard
          step={6}
          title={t("confined.form.risksTitle")}
          description={t("confined.form.risksDescription")}
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {confinedRiskCategories.map((category) => (
              <fieldset key={category.key} className="rounded-xl border border-neutral-light p-4 text-sm">
                <legend className="px-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t(`confined.riskCategories.${category.key}`)}</legend>
                {category.items.map((item) => (
                  <label key={item.slug} className="flex min-h-11 items-center gap-2 sm:min-h-10">
                    <input type="checkbox" name={category.key} value={item.slug} defaultChecked={String(editingPermit?.fields[category.key] ?? "").split(",").includes(item.slug)} className="h-4 w-4" />
                    {t(`confined.riskItems.${item.slug}`)}
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          step={7}
          title={t("confined.form.checklistTitle")}
          description={t("confined.form.checklistDescription")}
        >
          <ul className="divide-y divide-neutral-light/60 text-sm">
            {confinedQuestions.map((question) => (
              <li key={question.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="flex-1 basis-64">
                    {question.id.slice(1)}. {t(`confined.questions.${question.id}`)}
                  </span>
                  <AnswerRadios name={get_confined_check_field(question.id)} defaultValue={String(editingPermit?.fields[get_confined_check_field(question.id)] ?? "")} labels={answerLabels} />
                </div>

                {question.id === "q7" && (
                  <div className="mt-3 space-y-3 rounded-xl border border-neutral-light p-4">
                    {confinedEquipment.map((item) => (
                      <div key={item.id} className="flex flex-wrap items-center justify-between gap-3">
                        <span className="flex-1 basis-48">{t(`confined.equipment.${item.id}`)}</span>
                        <AnswerRadios name={get_confined_check_field(item.id)} defaultValue={String(editingPermit?.fields[get_confined_check_field(item.id)] ?? "")} labels={answerLabels} />
                      </div>
                    ))}
                    <div className="grid gap-3 pt-2 sm:grid-cols-2">
                      <input name="otherEquipment1" defaultValue={String(editingPermit?.fields.otherEquipment1 ?? "")} placeholder={t("confined.form.other")} aria-label={t("confined.form.otherEquipment", { number: 1 })} className={inputClass} />
                      <input name="otherEquipment2" defaultValue={String(editingPermit?.fields.otherEquipment2 ?? "")} placeholder={t("confined.form.other")} aria-label={t("confined.form.otherEquipment", { number: 2 })} className={inputClass} />
                    </div>
                  </div>
                )}

                {question.id === "q8" && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <input
                      name="ventilationTime"
                      defaultValue={String(editingPermit?.fields.ventilationTime ?? "")}
                      placeholder={t("confined.form.ventilationTime")}
                      aria-label={t("confined.form.ventilationTime")}
                      className={inputClass}
                    />
                    <input
                      name="airChanges"
                      defaultValue={String(editingPermit?.fields.airChanges ?? "")}
                      type="number"
                      min={0}
                      step="any"
                      placeholder={t("confined.form.airChanges")}
                      aria-label={t("confined.form.airChanges")}
                      className={inputClass}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </SectionCard>

        <p className="rounded-xl border border-neutral-light bg-neutral-light/20 px-4 py-3 text-sm">
          {t("confined.form.declaration")}
        </p>

        <SubmitButton className={`${primaryButtonClass} px-8`} pendingLabel={editingPermit ? t("confined.form.saving") : t("confined.form.creating")}>
          {editingPermit ? t("confined.form.save") : t("confined.form.create")}
        </SubmitButton>
      </form>
    </>
  );
}
