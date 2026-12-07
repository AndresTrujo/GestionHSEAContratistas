"use client";

import { useTranslations } from "use-intl";
import type { Semaphore } from "@/domain/contratistas";

// El valor del semáforo (ROJO/AMARILLO/VERDE) se guarda tal cual; solo se traduce su etiqueta.
const semaphoreStyles: Record<Semaphore, { className: string; dotClassName: string }> = {
  ROJO: { className: "bg-red-50 text-red-800 ring-red-300", dotClassName: "bg-red-600" },
  AMARILLO: { className: "bg-yellow-50 text-yellow-900 ring-yellow-400", dotClassName: "bg-yellow-400" },
  VERDE: { className: "bg-green-50 text-green-900 ring-brand-green", dotClassName: "bg-brand-green" },
};

/** Semáforo del personal o equipo. El texto acompaña al color para no depender solo de él. */
export function SemaphoreBadge({ semaphore }: { semaphore: Semaphore | null }) {
  const t = useTranslations("contractors.semaphore");
  if (!semaphore) return <span className="text-xs text-neutral-dark">—</span>;
  const style = semaphoreStyles[semaphore];
  return (
    <span
      title={t(`help.${semaphore}`)}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${style.className}`}
    >
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${style.dotClassName}`} />
      {t(`labels.${semaphore}`)}
    </span>
  );
}

/** Colaborador o equipo dado de baja: mismo formato que el semáforo, en rojo. */
export function InactiveBadge() {
  const t = useTranslations("contractors.semaphore");
  return (
    <span
      title={t("inactiveHelp")}
      className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-800 ring-1 ring-inset ring-red-300"
    >
      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-red-600" />
      {t("inactive")}
    </span>
  );
}
