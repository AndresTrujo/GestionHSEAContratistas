"use client";

import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "use-intl";
import { inputClass, labelClass, primaryButtonClass } from "@/components/administracion/estilos";
import { AreaSelector } from "@/components/permisos/AreaSelector";
import { ExecutorFields } from "@/components/permisos/ExecutorFields";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitField } from "@/components/permisos/PermitField";
import { SectionCard } from "@/components/permisos/SectionCard";
import {
  confinedEquipment,
  confinedGases,
  confinedMaxExecutors,
  confinedQuestions,
  confinedRiskCategories,
  confinedSlug,
  get_confined_check_field,
} from "@/config/espacios_confinados";
import {
  get_heights_checklist_field,
  heightsAnswerLabels,
  heightsChecklist,
  heightsMaxExecutors,
  heightsPpeOptions,
  heightsSlug,
  type HeightsAnswer,
} from "@/config/trabajos_alturas";
import {
  checklistAnswerLabels,
  get_checklist_field,
  hotWorkActivities,
  hotWorkChecklist,
  hotWorkMaxExecutors,
  hotWorkSlug,
  type ChecklistAnswer,
} from "@/config/trabajos_calientes";
import type { ExecutorFormOptions } from "@/lib/permisos/ejecutantes";
import { search_offline_employees } from "@/lib/sin_conexion/cliente/busqueda";
import { entries_from_form_data, type CaptureEntry } from "@/lib/sin_conexion/entradas";
import type { OfflinePackage } from "@/lib/sin_conexion/tipos";

export type OfflinePermitSlug = typeof heightsSlug | typeof hotWorkSlug | typeof confinedSlug;

interface OfflinePermitFormProps {
  slug: OfflinePermitSlug;
  offlinePackage: OfflinePackage;
  /** Guarda la captura en el dispositivo; lanza si no se pudo. */
  on_save: (entries: CaptureEntry[]) => Promise<void>;
}

const optionClass =
  "flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 has-[:checked]:border-brand-navy has-[:checked]:bg-brand-navy has-[:checked]:text-white sm:min-h-10";

const prefixBySlug: Record<OfflinePermitSlug, string> = {
  [heightsSlug]: "heights",
  [hotWorkSlug]: "hotWork",
  [confinedSlug]: "confined",
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function Radios<T extends string>({ name, values, label }: { name: string; values: readonly T[]; label: (value: T) => string }) {
  return (
    <span className="flex gap-2">
      {values.map((value) => (
        <label key={value} className={optionClass}>
          <input type="radio" name={name} value={value} required className="h-4 w-4" />
          {label(value)}
        </label>
      ))}
    </span>
  );
}

/**
 * Formulario sin conexión de trabajos en alturas, trabajos calientes y espacios confinados. Campos y reglas son los
 * mismos de la pantalla en línea; los ejecutantes salen del paquete descargado y el servidor vuelve a validar todo.
 */
export function OfflinePermitForm({ slug, offlinePackage, on_save }: OfflinePermitFormProps) {
  const t = useTranslations();
  const prefix = prefixBySlug[slug];
  const [error, set_error] = useState<string | null>(null);
  const [saving, set_saving] = useState(false);
  const submittingRef = useRef(false);

  const executorOptions: ExecutorFormOptions = useMemo(
    () => ({
      fixedProviderId: null,
      providers: offlinePackage.providers.map((provider) => ({
        id: provider.id,
        name: provider.name,
        staff: provider.staff.map((member) => ({ id: member.id, name: member.name, semaphore: member.semaphore, workTypes: member.workTypes })),
      })),
    }),
    [offlinePackage.providers],
  );
  const search_employees = useCallback(
    async (query: string) => search_offline_employees(offlinePackage.tfsEmployees, query),
    [offlinePackage.tfsEmployees],
  );

  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const unit = offlinePackage.requesterUnit;
  const unitField = slug === confinedSlug ? "company" : "department";
  const maxExecutors = slug === heightsSlug ? heightsMaxExecutors : slug === hotWorkSlug ? hotWorkMaxExecutors : confinedMaxExecutors;
  const workType = slug === heightsSlug ? "ALTURAS" : slug === hotWorkSlug ? "CALIENTES" : "CONFINADOS";
  const heightsAnswers = Object.keys(heightsAnswerLabels) as HeightsAnswer[];
  const checklistAnswers = Object.keys(checklistAnswerLabels) as ChecklistAnswer[];
  // Las claves se arman por permiso (heights.*, hotWork.*, confined.*): existen las tres en es.ts y en.ts.
  const translate_dynamic = t as unknown as (key: string, values?: Record<string, string | number>) => string;
  const translate_prefixed = (key: string, values?: Record<string, string | number>) => translate_dynamic(`${prefix}.${key}`, values);

  async function handle_submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    set_error(null);
    set_saving(true);
    try {
      const entries = entries_from_form_data(new FormData(event.currentTarget));
      const hasExecutor = entries.some(([name, value]) => /^executor(Tfs|Employee)?\d+$/.test(name) && value !== "");
      if (!hasExecutor) {
        set_error(t("executors.executorRequired", { position: 1 }));
        return;
      }
      try {
        await on_save(entries);
      } catch {
        set_error(t("offline.form.errorSave"));
      }
    } finally {
      submittingRef.current = false;
      set_saving(false);
    }
  }

  const general = (
    <div className="grid gap-4 sm:grid-cols-2">
      <AreaSelector
        departments={offlinePackage.areas.departments}
        subdepartments={offlinePackage.areas.subdepartments}
        initialDepartmentId={offlinePackage.areas.defaultDepartmentId}
        initialSubdepartmentId={null}
      />
      <div>
        <label htmlFor={`campo-${unitField}`} className={labelClass}>{t("permits.requesterUnit.department")}</label>
        <select id={`campo-${unitField}`} name={unitField} required defaultValue={unit.value} className={inputClass}>
          {(unit.options.includes(unit.value) ? unit.options : [...unit.options, unit.value]).map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      </div>
      <PermitField label={translate_prefixed("form.date")} name="date" type="date" defaultValue={today} />
      <PermitField label={translate_prefixed("form.workArea")} name="workArea" />
      {slug === confinedSlug ? (
        <PermitField label={translate_prefixed("form.task")} name="task" />
      ) : (
        <>
          {slug === hotWorkSlug && (
            <>
              <PermitField label={translate_prefixed("form.requesterName")} name="requesterName" />
              <PermitField label={translate_prefixed("form.requesterPosition")} name="requesterPosition" />
            </>
          )}
          <PermitField label={translate_prefixed("form.description")} name="description" rows={3} wide />
        </>
      )}
    </div>
  );

  const executors = (
    <ExecutorFields options={executorOptions} maxExecutors={maxExecutors} requiredWorkType={workType} search_employees={search_employees} />
  );

  const schedule = (
    <div className="grid gap-4 sm:grid-cols-2">
      <PermitField label={translate_prefixed("form.startTime")} name="startTime" type="time" />
      <PermitField label={translate_prefixed("form.endTime")} name="endTime" type="time" />
      {slug === confinedSlug && (
        <>
          <PermitField label={translate_prefixed("form.emergencyContact")} name="emergencyContact" />
          <PermitField label={translate_prefixed("form.emergencyPhone")} name="emergencyPhone" type="tel" />
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <h1 className="text-4xl uppercase">{t(`permits.types.${slug}.name`)}</h1>
      <p className="text-neutral-dark">{t("offline.form.subtitle")}</p>
      {error && <FormAlert>{error}</FormAlert>}
      <form onSubmit={handle_submit} className="space-y-6">
        <SectionCard step={1} title={translate_prefixed("form.generalTitle")} description={translate_prefixed("form.generalDescription")}>
          {general}
        </SectionCard>

        {slug === confinedSlug && (
          <SectionCard step={2} title={translate_prefixed("form.spaceTitle")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <PermitField label={translate_prefixed("form.spaceNumber")} name="spaceNumber" />
              <fieldset>
                <legend className={labelClass}>{translate_prefixed("form.riskClassification")}</legend>
                <div className="flex gap-2">
                  {(["I", "II"] as const).map((type) => (
                    <label key={type} className={optionClass}>
                      <input type="radio" name="riskType" value={type} required className="h-4 w-4" /> {t("confined.riskTypeValue", { type })}
                    </label>
                  ))}
                </div>
              </fieldset>
              <PermitField label={translate_prefixed("form.location")} name="location" />
              <PermitField label={translate_prefixed("form.position")} name="position" />
            </div>
          </SectionCard>
        )}

        <SectionCard step={slug === confinedSlug ? 3 : 2} title={translate_prefixed("form.executorsTitle")} description={translate_prefixed("form.executorsDescription")}>
          {executors}
        </SectionCard>

        {slug === heightsSlug && (
          <>
            <SectionCard step={3} title={translate_prefixed("form.scheduleTitle")} description={translate_prefixed("form.scheduleDescription")}>{schedule}</SectionCard>
            <SectionCard step={4} title={translate_prefixed("form.checklistTitle")} description={translate_prefixed("form.checklistDescription")}>
              <div className="space-y-4">
                {heightsChecklist.map((group) => (
                  <fieldset key={group.title} className="rounded-xl border border-neutral-light p-4">
                    <legend className="px-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t(`heights.checklistGroups.${group.items[0].id}`)}</legend>
                    <ul className="divide-y divide-neutral-light/60">
                      {group.items.map((item) => (
                        <li key={item.id} className="py-3 text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className="flex-1 basis-64">{item.id}. {t(`heights.checklist.${item.id}`)}</span>
                            <Radios name={get_heights_checklist_field(item.id)} values={heightsAnswers} label={(value) => t(`heights.answers.${value}`)} />
                          </div>
                          {item.id === "2" && (
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {heightsPpeOptions.map((option) => (
                                <label key={option.slug} className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 sm:min-h-10">
                                  <input type="checkbox" name="ppe" value={option.slug} className="h-4 w-4" />
                                  {t(`heights.ppe.${option.slug}`)}
                                </label>
                              ))}
                              <input name="ppeOther" placeholder={t("heights.form.ppeOther")} aria-label={t("heights.form.ppeOtherAria")} className={`${inputClass} sm:max-w-48`} />
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                ))}
              </div>
            </SectionCard>
          </>
        )}

        {slug === hotWorkSlug && (
          <>
            <SectionCard step={3} title={translate_prefixed("form.activitiesTitle")} description={translate_prefixed("form.activitiesDescription")}>
              <fieldset className="mb-5">
                <legend className="sr-only">{translate_prefixed("form.activitiesLegend")}</legend>
                <div className="flex flex-wrap gap-3">
                  {hotWorkActivities.map((activity) => (
                    <label key={activity.slug} className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 text-sm sm:min-h-10">
                      <input type="checkbox" name="activities" value={activity.slug} className="h-4 w-4" />
                      {t(`hotWork.activities.${activity.slug}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
              {schedule}
              <label className="mt-5 flex items-start gap-3 rounded-xl border border-neutral-light p-4 text-sm">
                <input type="checkbox" name="requiresTfsWorkSignature" defaultChecked className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <span className="block font-bold text-brand-navy">{t("hotWork.form.tfsSignatureQuestion")}</span>
                  <span className="mt-1 block text-neutral-dark">{t("hotWork.form.tfsSignatureHint")}</span>
                </span>
              </label>
            </SectionCard>
            <SectionCard step={4} title={translate_prefixed("form.checklistTitle")} description={translate_prefixed("form.checklistDescription")}>
              <div className="space-y-4">
                {hotWorkChecklist.map((group) => (
                  <fieldset key={group.title} className="rounded-xl border border-neutral-light p-4">
                    <legend className="px-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t(`hotWork.checklistGroups.${group.items[0].number}`)}</legend>
                    <ul className="divide-y divide-neutral-light/60">
                      {group.items.map((item) => (
                        <li key={item.number} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                          <span className="flex-1 basis-64">{item.number}. {t(`hotWork.checklist.${item.number}`)}</span>
                          <Radios name={get_checklist_field(item.number)} values={checklistAnswers} label={(value) => t(`hotWork.answers.${value}`)} />
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                ))}
              </div>
            </SectionCard>
          </>
        )}

        {slug === confinedSlug && (
          <>
            <SectionCard step={4} title={translate_prefixed("form.scheduleTitle")} description={translate_prefixed("form.scheduleDescription")}>{schedule}</SectionCard>
            <SectionCard step={5} title={translate_prefixed("form.monitoringTitle")} description={translate_prefixed("form.monitoringDescription")}>
              <div className="mb-5 grid gap-4 sm:grid-cols-2">
                <fieldset>
                  <legend className={labelClass}>{translate_prefixed("form.monitoringMode")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {(["permanent", "periodic"] as const).map((mode) => (
                      <label key={mode} className={optionClass}>
                        <input type="radio" name="monitoringMode" value={mode} required className="h-4 w-4" />
                        {t(`confined.form.${mode}`)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <label htmlFor="campo-monitoringFrequency" className={labelClass}>{translate_prefixed("form.frequency")}</label>
                  <input id="campo-monitoringFrequency" name="monitoringFrequency" type="number" min={1} className={inputClass} />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {confinedGases.map((gas) => (
                  <div key={gas.key}>
                    <label htmlFor={`campo-initial_${gas.key}`} className={labelClass}>{`${t(`confined.gases.${gas.key}`)} · ${gas.limitLabel}`}</label>
                    <input id={`campo-initial_${gas.key}`} name={`initial_${gas.key}`} type="number" min={0} step="any" required className={inputClass} />
                  </div>
                ))}
              </div>
            </SectionCard>
            <SectionCard step={6} title={translate_prefixed("form.risksTitle")} description={translate_prefixed("form.risksDescription")}>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {confinedRiskCategories.map((category) => (
                  <fieldset key={category.key} className="rounded-xl border border-neutral-light p-4 text-sm">
                    <legend className="px-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t(`confined.riskCategories.${category.key}`)}</legend>
                    {category.items.map((item) => (
                      <label key={item.slug} className="flex min-h-11 items-center gap-2 sm:min-h-10">
                        <input type="checkbox" name={category.key} value={item.slug} className="h-4 w-4" />
                        {t(`confined.riskItems.${item.slug}`)}
                      </label>
                    ))}
                  </fieldset>
                ))}
              </div>
            </SectionCard>
            <SectionCard step={7} title={translate_prefixed("form.checklistTitle")} description={translate_prefixed("form.checklistDescription")}>
              <ul className="divide-y divide-neutral-light/60 text-sm">
                {confinedQuestions.map((question) => (
                  <li key={question.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="flex-1 basis-64">{question.id.slice(1)}. {t(`confined.questions.${question.id}`)}</span>
                      <Radios name={get_confined_check_field(question.id)} values={checklistAnswers} label={(value) => t(`confined.answers.${value}`)} />
                    </div>
                    {question.id === "q7" && (
                      <div className="mt-3 space-y-3 rounded-xl border border-neutral-light p-4">
                        {confinedEquipment.map((item) => (
                          <div key={item.id} className="flex flex-wrap items-center justify-between gap-3">
                            <span className="flex-1 basis-48">{t(`confined.equipment.${item.id}`)}</span>
                            <Radios name={get_confined_check_field(item.id)} values={checklistAnswers} label={(value) => t(`confined.answers.${value}`)} />
                          </div>
                        ))}
                        <div className="grid gap-3 pt-2 sm:grid-cols-2">
                          <input name="otherEquipment1" placeholder={t("confined.form.other")} aria-label={t("confined.form.otherEquipment", { number: 1 })} className={inputClass} />
                          <input name="otherEquipment2" placeholder={t("confined.form.other")} aria-label={t("confined.form.otherEquipment", { number: 2 })} className={inputClass} />
                        </div>
                      </div>
                    )}
                    {question.id === "q8" && (
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <input name="ventilationTime" placeholder={t("confined.form.ventilationTime")} aria-label={t("confined.form.ventilationTime")} className={inputClass} />
                        <input name="airChanges" type="number" min={0} step="any" placeholder={t("confined.form.airChanges")} aria-label={t("confined.form.airChanges")} className={inputClass} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </SectionCard>
          </>
        )}

        <p className="rounded-xl border border-neutral-light bg-neutral-light/20 px-4 py-3 text-sm">{translate_prefixed("form.declaration")}</p>
        <button type="submit" disabled={saving} className={`${primaryButtonClass} px-8`}>
          {saving ? t("offline.form.saving") : t("offline.form.save")}
        </button>
      </form>
    </div>
  );
}
