"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { inputClass, labelClass } from "@/components/administracion/estilos";
import type { ExecutorFormOptions, TfsEmployeeOption } from "@/lib/permisos/ejecutantes";
import { TfsEmployeePicker } from "./TfsEmployeePicker";

interface ExecutorFieldsProps {
  options: ExecutorFormOptions;
  maxExecutors: number;
  requiredWorkType: string | null;
  startPosition?: number;
  initialProviderId?: string | null;
  requireExecutor?: boolean;
  /** Búsqueda de empleados TFS; sin conexión se inyecta una sobre el paquete descargado. */
  search_employees?: (query: string) => Promise<TfsEmployeeOption[]>;
}

/** Muestra seis ejecutantes inicialmente y agrega dos espacios al completar todos los visibles. */
export function ExecutorFields({ options, maxExecutors, requiredWorkType, startPosition = 0, initialProviderId = null, requireExecutor = true, search_employees }: ExecutorFieldsProps) {
  const initialProvider = options.fixedProviderId === null ? (initialProviderId ?? "") : String(options.fixedProviderId);
  const [providerId, set_provider_id] = useState(initialProvider);
  const [visibleCount, set_visible_count] = useState(Math.min(maxExecutors, 100 - startPosition));
  const [filled, set_filled] = useState<Record<number, boolean>>({});
  const provider = options.providers.find((item) => String(item.id) === providerId);
  const isFixed = options.fixedProviderId !== null;
  const t = useTranslations();

  function update_position(position: number, value: string) {
    const next = { ...filled, [position]: Boolean(value) };
    set_filled(next);
    if (Array.from({ length: visibleCount }, (_, index) => startPosition + index + 1).every((item) => next[item])) {
      set_visible_count((count) => Math.min(count + 2, 100 - startPosition));
    }
  }

  return (
    <div>
      <input type="hidden" name="executorCount" value={startPosition + visibleCount} />
      {isFixed ? (
        <input type="hidden" name="providerId" value={providerId} />
      ) : (
        <div className="mb-4">
          <label htmlFor="providerId" className={labelClass}>{t("executors.contractorQuestion")}</label>
          <select id="providerId" name="providerId" value={providerId} onChange={(event) => { set_provider_id(event.target.value); set_filled({}); }} className={inputClass}>
            <option value="">{t("executors.tfsOption")}</option>
            {options.providers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: visibleCount }, (_, index) => {
          const position = startPosition + index + 1;
          const hint = position === 1 ? t("executors.executorRequired", { position }) : t("executors.executor", { position });
          if (!provider) {
            return (
              <div key={position}>
                <label htmlFor={`executor${position}`} className={labelClass}>{hint}</label>
                <TfsEmployeePicker id={`executor${position}`} name={`executorTfs${position}`} required={requireExecutor && index === 0} on_value_change={(value) => update_position(position, value)} search={search_employees} />
              </div>
            );
          }
          return (
            <div key={`${provider.id}-${position}`}>
              <label htmlFor={`executorEmployee${position}`} className={labelClass}>{hint}</label>
              <select id={`executorEmployee${position}`} name={`executorEmployee${position}`} defaultValue="" required={requireExecutor && index === 0} onChange={(event) => update_position(position, event.target.value)} className={inputClass}>
                <option value="">{t("executors.chooseWorker")}</option>
                {provider.staff.map((member) => {
                  const isGreen = member.semaphore === "VERDE";
                  const lacksWorkType = requiredWorkType !== null && !member.workTypes.some((type) => type === requiredWorkType);
                  return (
                    <option key={member.id} value={member.id} disabled={!isGreen || lacksWorkType}>
                      {member.name}
                      {!isGreen ? ` — ${t("permits.participants.semaphore", { color: member.semaphore ?? "none" })}` : ""}
                      {isGreen && lacksWorkType ? t("executors.noWorkType") : ""}
                    </option>
                  );
                })}
              </select>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-neutral-dark">{t("executors.autoAddHint")}</p>
      {provider && <p className="mt-1 text-xs text-neutral-dark">{requiredWorkType ? t("executors.greenOnlyWithWorkType") : t("executors.greenOnly")}</p>}
    </div>
  );
}
