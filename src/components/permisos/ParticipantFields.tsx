"use client";

import { useState } from "react";
import { inputClass, labelClass } from "@/components/administracion/estilos";
import type { ExecutorFormOptions } from "@/lib/permisos/ejecutantes";
import { TfsEmployeePicker } from "./TfsEmployeePicker";

interface ParticipantFieldsProps {
  options: ExecutorFormOptions;
  maxParticipants: number;
  startPosition?: number;
  initialProviderId?: string | null;
  requireParticipant?: boolean;
  /** Solo Supervisor HSEA y Admin HSEA ven el botón para eliminar espacios. */
  canRemoveParticipants?: boolean;
}

/** Muestra seis participantes inicialmente y agrega dos espacios al completar todos los visibles. */
export function ParticipantFields({ options, maxParticipants, startPosition = 0, initialProviderId = null, requireParticipant = true, canRemoveParticipants = false }: ParticipantFieldsProps) {
  const initialProvider = options.fixedProviderId === null ? (initialProviderId ?? "") : String(options.fixedProviderId);
  const [providerId, set_provider_id] = useState(initialProvider);
  const [visibleCount, set_visible_count] = useState(Math.min(maxParticipants, 100 - startPosition));
  const [filled, set_filled] = useState<Record<number, boolean>>({});
  const [removed, set_removed] = useState<Record<number, boolean>>({});
  const provider = options.providers.find((item) => String(item.id) === providerId);
  const isFixed = options.fixedProviderId !== null;
  const activePositions = Array.from({ length: visibleCount }, (_, index) => startPosition + index + 1).filter((position) => !removed[position]);
  // En el alta debe quedar al menos un participante; al editar se pueden quitar todos los espacios nuevos.
  const canRemove = !requireParticipant || activePositions.length > 1;

  function update_position(position: number, value: string) {
    const next = { ...filled, [position]: Boolean(value) };
    set_filled(next);
    if (activePositions.length > 0 && activePositions.every((item) => next[item])) {
      set_visible_count((count) => Math.min(count + 2, 100 - startPosition));
    }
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
          <span className={labelClass}>¿Participan colaboradores de un contratista?</span>
          <select name="providerId" value={providerId} onChange={(event) => { set_provider_id(event.target.value); set_filled({}); set_removed({}); }} className={inputClass}>
            <option value="">No (personal TFS)</option>
            {options.providers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {activePositions.map((position, index) => {
          const isRequired = requireParticipant && index === 0;
          const label = `Participante ${position}${isRequired ? " (obligatorio)" : ""}`;
          const removeButton = (
            <button
              type="button"
              onClick={() => remove_position(position)}
              disabled={!canRemove}
              aria-label={`Eliminar participante ${position}`}
              title={canRemove ? "Eliminar participante" : "Debe haber al menos un participante"}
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
                  {provider ? (
                    <select id={`participante-${position}`} name={`participantStaff${position}`} defaultValue="" required={isRequired} onChange={(event) => update_position(position, event.target.value)} className={inputClass}>
                      <option value="">Elige un colaborador de {provider.name}</option>
                      {provider.staff.map((member) => (
                        <option key={member.id} value={member.id} disabled={member.semaphore !== "VERDE"}>
                          {member.name}
                          {member.semaphore !== "VERDE" ? ` — semáforo ${member.semaphore ? member.semaphore.toLowerCase() : "sin datos"}` : ""}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <TfsEmployeePicker id={`participante-${position}`} name={`participantEmployee${position}`} required={isRequired} on_value_change={(value) => update_position(position, value)} />
                  )}
                </div>
                {canRemoveParticipants && removeButton}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-neutral-dark">Al completar todos los espacios disponibles se agregarán automáticamente dos más. Máximo 100 participantes.</p>
    </div>
  );
}
