"use client";

import { useState } from "react";

interface ExistingParticipant {
  position: number;
  name: string;
  job: string;
  company: string;
  /** Ya registró su firma en el JSA. */
  signed: boolean;
}

interface ExistingParticipantsListProps {
  participants: ExistingParticipant[];
  /** Solo Supervisor HSEA y Admin HSEA ven y usan el botón de eliminar. */
  canRemove?: boolean;
}

/**
 * Participantes ya registrados del JSA. Cada uno puede marcarse para eliminarse al guardar: se envía en
 * `removeParticipant` y el servidor lo da de baja (sus datos y su firma se conservan como evidencia).
 */
export function ExistingParticipantsList({ participants, canRemove = false }: ExistingParticipantsListProps) {
  const [marked, set_marked] = useState<Record<number, boolean>>({});
  const remaining = participants.filter((item) => !marked[item.position]).length;

  function toggle(position: number) {
    set_marked((current) => ({ ...current, [position]: !current[position] }));
  }

  return (
    <div className="mb-4 rounded-xl border border-neutral-light p-4">
      <p className="mb-2 text-sm font-bold text-brand-navy">Participantes actuales</p>
      <ul className="space-y-2 text-sm">
        {participants.map((participant) => {
          const isMarked = Boolean(marked[participant.position]);
          const cannotRemove = !isMarked && remaining <= 1;
          return (
            <li key={participant.position} className="flex flex-wrap items-center justify-between gap-2">
              <span className={isMarked ? "text-neutral-dark line-through" : undefined}>
                #{participant.position} · {participant.name} · {participant.job} · {participant.company}
                {participant.signed && !isMarked && <span className="ml-2 text-xs text-green-800">✓ firmó</span>}
                {isMarked && (
                  <span className="ml-2 text-xs font-bold text-red-700 no-underline">
                    {participant.signed ? "Se eliminará al guardar (su firma se conserva como evidencia)" : "Se eliminará al guardar"}
                  </span>
                )}
              </span>
              {isMarked && <input type="hidden" name="removeParticipant" value={participant.position} />}
              {canRemove && <button
                type="button"
                onClick={() => toggle(participant.position)}
                disabled={cannotRemove}
                aria-label={`${isMarked ? "Conservar" : "Eliminar"} al participante ${participant.position}`}
                title={cannotRemove ? "Debe quedar al menos un participante" : undefined}
                className={`min-h-9 rounded-lg border px-3 py-1 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 ${
                  isMarked ? "border-neutral-dark/60 text-neutral-dark hover:bg-neutral-light/40" : "border-red-300 text-red-700 hover:bg-red-50"
                }`}
              >
                {isMarked ? "Deshacer" : "Eliminar"}
              </button>}
            </li>
          );
        })}
      </ul>
      {canRemove && <p className="mt-2 text-xs text-neutral-dark">Los cambios se aplican al guardar. Los participantes eliminados dejan de ser requeridos para las aprobaciones.</p>}
    </div>
  );
}
