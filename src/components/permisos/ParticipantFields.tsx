"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { inputClass, labelClass } from "@/components/administracion/estilos";
import type { ExecutorFormOptions, TfsEmployeeOption } from "@/lib/permisos/ejecutantes";
import { TfsEmployeePicker } from "./TfsEmployeePicker";

interface ParticipantFieldsProps {
  options: ExecutorFormOptions;
  maxParticipants: number;
  startPosition?: number;
  initialProviderId?: string | null;
  requireParticipant?: boolean;
  /** Solo Supervisor HSEA y Admin HSEA ven el botón para eliminar espacios. */
  canRemoveParticipants?: boolean;
  /** Búsqueda de empleados TFS; sin conexión se inyecta una sobre el paquete de datos. */
  search_employees?: (query: string) => Promise<TfsEmployeeOption[]>;
  /** Permite capturar un participante a mano (nombre, puesto y compañía) cuando no está registrado en la plataforma. */
  allowManual?: boolean;
  /** Fecha pasada del trabajo: permite elegir a quien estaba en verde ese día. */
  pastWorkDay?: string | null;
}

/** Muestra seis participantes inicialmente y agrega dos espacios al completar todos los visibles. */
export function ParticipantFields({ options, maxParticipants, startPosition = 0, initialProviderId = null, requireParticipant = true, canRemoveParticipants = false, search_employees, allowManual = false, pastWorkDay = null }: ParticipantFieldsProps) {
  const t = useTranslations("permits.participants");
  const o = useTranslations("offline.form");
  const initialProvider = options.fixedProviderId === null ? (initialProviderId ?? "") : String(options.fixedProviderId);
  const [providerId, set_provider_id] = useState(initialProvider);
  const [visibleCount, set_visible_count] = useState(Math.min(maxParticipants, 100 - startPosition));
  const [filled, set_filled] = useState<Record<number, boolean>>({});
  const [removed, set_removed] = useState<Record<number, boolean>>({});
  const [manual, set_manual] = useState<Record<number, boolean>>({});
  const provider = options.providers.find((item) => String(item.id) === providerId);
  const isFixed = options.fixedProviderId !== null;
  const activePositions = Array.from({ length: visibleCount }, (_, index) => startPosition + index + 1).filter((position) => !removed[position]);
  // En el alta debe quedar al menos un participante; al editar se pueden quitar todos los espacios nuevos.
  const canRemove = !requireParticipant || activePositions.length > 1;

  function can_choose(member: (typeof options.providers)[number]["staff"][number]): boolean {
    if (member.semaphore === "VERDE") return true;
    return pastWorkDay !== null && Boolean(member.greenUntil) && pastWorkDay <= String(member.greenUntil);
  }

  function update_position(position: number, value: string) {
    const next = { ...filled, [position]: Boolean(value) };
    set_filled(next);
    if (activePositions.length > 0 && activePositions.every((item) => next[item])) {
      set_visible_count((count) => Math.min(count + 2, 100 - startPosition));
    }
  }

  /** Cambia el espacio entre elegir a la persona del registro y escribirla a mano. */
  function toggle_manual(position: number) {
    set_manual((current) => ({ ...current, [position]: !current[position] }));
    set_filled((current) => ({ ...current, [position]: false }));
  }

  /** Quita el espacio: se desmonta, así que sus campos no se envían y el servidor lo ignora. */
  function remove_position(position: number) {
    set_removed((current) => ({ ...current, [position]: true }));
    set_filled((current) => ({ ...current, [position]: false }));
  }

  return (
    <div>
      <input type="hidden" name="participantCount" value={startPosition + visibleCount} />
      {isFixed ? (
        <input type="hidden" name="providerId" value={providerId} />
      ) : (
        <label className="mb-4 block max-w-xl">
          <span className={labelClass}>{t("contractorQuestion")}</span>
          <select name="providerId" value={providerId} onChange={(event) => { set_provider_id(event.target.value); set_filled({}); set_removed({}); set_manual({}); }} className={inputClass}>
            <option value="">{t("noContractor")}</option>
            {options.providers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {activePositions.map((position, index) => {
          const isRequired = requireParticipant && index === 0;
          const label = isRequired ? t("participantRequired", { position }) : t("participant", { position });
          const removeButton = (
            <button
              type="button"
              onClick={() => remove_position(position)}
              disabled={!canRemove}
              aria-label={t("remove", { position })}
              title={canRemove ? t("removeTitle") : t("atLeastOne")}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-red-600/60 px-3 text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-10 sm:min-w-10"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" />
              </svg>
            </button>
          );
          return (
            <div key={`${providerId}-${position}`} className="block">
              <label htmlFor={`participante-${position}`} className={labelClass}>{label}</label>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  {manual[position] ? (
                    <div className="space-y-2">
                      <input id={`participante-${position}`} name={`participant${position}Name`} required={isRequired} placeholder={o("manualName")} aria-label={o("manualName")} onChange={(event) => update_position(position, event.target.value.trim())} className={inputClass} />
                      <input name={`participant${position}Job`} placeholder={o("manualJob")} aria-label={o("manualJob")} className={inputClass} />
                      <input name={`participant${position}Company`} defaultValue={provider?.name ?? ""} placeholder={o("manualCompany")} aria-label={o("manualCompany")} className={inputClass} />
                    </div>
                  ) : provider ? (
                    <select key={pastWorkDay ?? "today"} id={`participante-${position}`} name={`participantStaff${position}`} defaultValue="" required={isRequired} onChange={(event) => update_position(position, event.target.value)} className={inputClass}>
                      <option value="">{t("chooseWorker", { provider: provider.name })}</option>
                      {provider.staff.map((member) => (
                        <option key={member.id} value={member.id} disabled={!can_choose(member)}>
                          {member.name}
                          {!can_choose(member) ? ` — ${t("semaphore", { color: member.semaphore ?? "none" })}` : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <TfsEmployeePicker id={`participante-${position}`} name={`participantEmployee${position}`} required={isRequired} on_value_change={(value) => update_position(position, value)} search={search_employees} />
                  )}
                  {allowManual && (
                    <button type="button" onClick={() => toggle_manual(position)} className="mt-1 inline-flex min-h-11 items-center text-sm font-bold text-brand-navy underline sm:min-h-8">
                      {manual[position] ? o("manualBack") : o("manualToggle")}
                    </button>
                  )}
                </div>
                {canRemoveParticipants && removeButton}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-neutral-dark">{t("autoAddHint")}</p>
    </div>
  );
}
