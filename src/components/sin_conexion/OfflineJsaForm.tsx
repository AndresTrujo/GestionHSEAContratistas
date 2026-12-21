"use client";

import { useCallback, useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslations } from "use-intl";
import { primaryButtonClass } from "@/components/administracion/estilos";
import { AreaSelector } from "@/components/permisos/AreaSelector";
import { FormAlert } from "@/components/permisos/FormAlert";
import { JsaAnalysis } from "@/components/permisos/JsaAnalysis";
import { JsaSubmitButton } from "@/components/permisos/JsaForm";
import { JsaRiskGate } from "@/components/permisos/JsaRiskGate";
import { JsaChecklistsSection, JsaLegend, JsaPermitQuestions } from "@/components/permisos/JsaSecciones";
import { ParticipantFields } from "@/components/permisos/ParticipantFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { PermitField } from "@/components/permisos/PermitField";
import { SectionCard } from "@/components/permisos/SectionCard";
import { inputClass, labelClass } from "@/components/administracion/estilos";
import { jsaMaxParticipants, offlineStepHazardNumbers } from "@/config/jsa";
import type { WorkPermit } from "@/domain/permisos";
import type { ExecutorFormOptions } from "@/lib/permisos/ejecutantes";
import { parse_jsa_content } from "@/lib/permisos/jsa_contenido";
import { find_offline_certification_issues, type OfflineCertificationIssue } from "@/lib/sin_conexion/certificaciones";
import { search_offline_employees } from "@/lib/sin_conexion/cliente/busqueda";
import { entries_from_form_data, entries_to_form_data, type CaptureEntry } from "@/lib/sin_conexion/entradas";
import type { OfflinePackage } from "@/lib/sin_conexion/tipos";

interface OfflineJsaFormProps {
  offlinePackage: OfflinePackage;
  /** Captura rechazada que se corrige y reenvía (el contenido se recupera; los participantes se vuelven a elegir). */
  initialEntries?: CaptureEntry[] | null;
  /** Guarda la captura en el dispositivo; lanza si no se pudo. */
  on_save: (entries: CaptureEntry[]) => Promise<void>;
  /** Hora de captura usada para validar certificaciones (D10); por omisión, ahora. */
  now?: () => Date;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Fecha y hora locales del dispositivo para los campos del encabezado. */
function get_local_date_time(date: Date): { day: string; time: string } {
  return {
    day: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

/** Formulario del paso previo de un JSA con la misma estructura que el de la pantalla en línea, sobre el paquete descargado. */
export function OfflineJsaForm({ offlinePackage, initialEntries = null, on_save, now = () => new Date() }: OfflineJsaFormProps) {
  const t = useTranslations("jsa");
  const o = useTranslations("offline.form");
  const p = useTranslations("permits");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [error, set_error] = useState<string | null>(null);
  const [issues, set_issues] = useState<OfflineCertificationIssue[]>([]);
  const [saving, set_saving] = useState(false);
  const submittingRef = useRef(false);
  const [workDay, set_work_day] = useState(() => String(initialEntries?.find(([name]) => name === "date")?.[1] ?? ""));

  const initial = useMemo(() => {
    if (!initialEntries) return null;
    const parsed = parse_jsa_content(entries_to_form_data(initialEntries), { allowUnmitigated: true });
    if (!parsed.ok) return null;
    const permit: WorkPermit = {
      id: "borrador",
      permitTypeSlug: "analisis-seguridad-jsa",
      status: "draft",
      requestedByEmployeeNumber: offlinePackage.actor.employeeNumber,
      providerId: null,
      signatures: [],
      fields: parsed.fields,
      createdAt: "",
      createdBy: "",
      updatedAt: "",
      updatedBy: "",
    };
    return permit;
  }, [initialEntries, offlinePackage.actor.employeeNumber]);

  const executorOptions: ExecutorFormOptions = useMemo(
    () => ({
      fixedProviderId: null,
      providers: offlinePackage.providers.map((provider) => ({
        id: provider.id,
        name: provider.name,
        staff: provider.staff.map((member) => ({
          id: member.id,
          name: member.name,
          semaphore: member.semaphore,
          workTypes: member.workTypes,
          greenUntil: member.greenUntil,
        })),
      })),
    }),
    [offlinePackage.providers],
  );
  const search_employees = useCallback(
    async (query: string) => search_offline_employees(offlinePackage.tfsEmployees, query),
    [offlinePackage.tfsEmployees],
  );

  const current = now();
  const { day, time } = get_local_date_time(current);
  const initialArea = initialEntries
    ? Number(initialEntries.find(([name]) => name === "departmentId")?.[1]) || offlinePackage.areas.defaultDepartmentId
    : offlinePackage.areas.defaultDepartmentId;
  const initialSubdepartment = initialEntries ? Number(initialEntries.find(([name]) => name === "subdepartmentId")?.[1]) || null : null;
  const unit = offlinePackage.requesterUnit;
  const initialUnit = String(initial?.fields.company ?? unit.value);

  async function handle_submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    set_error(null);
    set_saving(true);
    try {
      const entries = entries_from_form_data(new FormData(event.currentTarget));
      const formData = entries_to_form_data(entries);
      const content = parse_jsa_content(formData);
      if (!content.ok) {
        set_error(content.errorCode === "unmitigatedRisk" ? t("residual.errorUnmitigated") : o("errorIncomplete"));
        return;
      }
      const hasParticipant = entries.some(([name, value]) => (/^participant(Staff|Employee)\d+$/.test(name) || /^participant\d+Name$/.test(name)) && value.trim() !== "");
      if (!hasParticipant) {
        set_error(o("errorNoParticipant"));
        return;
      }
      const found = find_offline_certification_issues(entries, offlinePackage, now().toISOString());
      if (found.length > 0) {
        set_issues(found);
        dialogRef.current?.showModal();
        return;
      }
      try {
        await on_save(entries);
      } catch {
        set_error(o("errorSave"));
      }
    } finally {
      submittingRef.current = false;
      set_saving(false);
    }
  }

  return (
    <>
      <PageHeader title={o("title")} subtitle={o("subtitle")} />
      {error && <FormAlert>{error}</FormAlert>}
      <form
        onSubmit={handle_submit}
        onChange={(event) => {
          const field = event.target as unknown as HTMLInputElement;
          if (field.name === "date") set_work_day(field.value);
        }}
        className="space-y-6"
        aria-busy={saving}
      >
        <JsaRiskGate>
          <SectionCard step={1} title={t("form.generalTitle")} description={t("form.generalDescription")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <AreaSelector
                departments={offlinePackage.areas.departments}
                subdepartments={offlinePackage.areas.subdepartments}
                initialDepartmentId={initialArea}
                initialSubdepartmentId={initialSubdepartment}
              />
              <PermitField label={t("form.jobName")} name="jobName" defaultValue={String(initial?.fields.jobName ?? "")} />
              <PermitField label={t("form.location")} name="location" defaultValue={String(initial?.fields.location ?? "")} />
              <div>
                <label htmlFor="campo-company" className={labelClass}>{p("requesterUnit.department")}</label>
                <select id="campo-company" name="company" required defaultValue={initialUnit} className={inputClass}>
                  {(unit.options.includes(initialUnit) ? unit.options : [...unit.options, initialUnit]).map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </div>
              <PermitField label={t("form.date")} name="date" type="date" defaultValue={String(initial?.fields.date ?? day)} />
              <PermitField label={t("form.time")} name="time" type="time" defaultValue={String(initial?.fields.time ?? time)} />
            </div>
          </SectionCard>

          <JsaPermitQuestions editingPermit={initial} />
          <JsaAnalysis legend={<JsaLegend />} initialPermit={initial} stepHazardNumbers={offlineStepHazardNumbers} />
          <JsaChecklistsSection editingPermit={initial} />

          <SectionCard step={6} title={t("form.participantsTitle")} description={t("form.participantsDescription")}>
            {initial && <p className="mb-3 text-sm font-bold text-brand-navy">{o("participantsEditHint")}</p>}
            <ParticipantFields options={executorOptions} maxParticipants={jsaMaxParticipants} search_employees={search_employees} allowManual pastWorkDay={workDay && workDay < day ? workDay : null} />
          </SectionCard>

          <JsaSubmitButton disabled={saving} className={`${primaryButtonClass} px-8`}>
            {saving ? o("saving") : o("save")}
          </JsaSubmitButton>
        </JsaRiskGate>
      </form>

      <dialog
        ref={dialogRef}
        aria-labelledby="offline-cert-title"
        className="m-auto w-[min(32rem,92vw)] rounded-xl border border-neutral-light p-0 shadow-xl backdrop:bg-brand-navy/60"
      >
        <div className="p-6">
          <h2 id="offline-cert-title" className="mb-2 text-2xl uppercase text-red-800">{o("certTitle")}</h2>
          <p className="mb-3 text-sm">{o("certBody")}</p>
          <ul className="mb-4 space-y-3 text-sm">
            {issues.map((issue) => (
              <li key={issue.name}>
                <strong>{issue.name}</strong>
                <ul className="ml-5 list-disc">
                  {issue.missing.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => dialogRef.current?.close()} className={`${primaryButtonClass} bg-brand-navy! px-6`}>
            {o("understood")}
          </button>
        </div>
      </dialog>
    </>
  );
}
