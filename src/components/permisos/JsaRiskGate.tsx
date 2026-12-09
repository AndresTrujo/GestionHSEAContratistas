"use client";

import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { primaryButtonClass } from "@/components/administracion/estilos";
import { jsaRiskCountermeasures } from "@/config/jsa";

/** Lo usan los pasos para avisar si quedaron con riesgo inaceptable sin mitigar. Estable: no re-renderiza los pasos. */
export const JsaRiskReporterContext = createContext<{ report_step: (row: number, blocked: boolean) => void } | null>(null);

/** Pasos bloqueados y apertura del aviso; lo usa el botón de envío del JSA. */
export const JsaRiskStateContext = createContext<{ blockedSteps: number[]; open_risk_modal: () => void } | null>(null);

/** Id del contenedor de un paso, para llevar a él desde el aviso. */
export function get_jsa_step_anchor(row: number): string {
  return `jsa-paso-${row}`;
}

/** Contramedidas sugeridas y la nota de que son controles administrativos-manual limitativos. */
function CountermeasuresList() {
  const t = useTranslations("jsa.residual");
  return (
    <>
      <p className="mb-2 font-bold">{t("countermeasuresTitle")}</p>
      <ul className="mb-3 ml-5 list-disc space-y-1">
        {jsaRiskCountermeasures.map((item) => (
          <li key={item.id}>{t(`countermeasures.${item.id}`)}</li>
        ))}
      </ul>
      <p className="text-xs text-neutral-dark">{t("countermeasuresNote")}</p>
    </>
  );
}

/**
 * Regla del riesgo inaceptable del JSA: mientras algún paso tenga R ≥ 12 sin riesgo residual válido, el botón de envío
 * queda desactivado y al intentar usarlo se abre un aviso con los pasos y las contramedidas. También pone un botón
 * flotante (abajo a la derecha) para consultar las contramedidas en cualquier momento.
 */
export function JsaRiskGate({ children }: { children: ReactNode }) {
  const t = useTranslations("jsa.residual");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [blocked, set_blocked] = useState<Record<number, boolean>>({});
  const [panelOpen, set_panel_open] = useState(false);

  const report_step = useCallback((row: number, isBlocked: boolean) => {
    set_blocked((current) => (Boolean(current[row]) === isBlocked ? current : { ...current, [row]: isBlocked }));
  }, []);
  const reporter = useMemo(() => ({ report_step }), [report_step]);

  const open_risk_modal = useCallback(() => {
    set_panel_open(false);
    dialogRef.current?.showModal();
  }, []);
  const blockedSteps = useMemo(
    () =>
      Object.entries(blocked)
        .filter(([, isBlocked]) => isBlocked)
        .map(([row]) => Number(row))
        .sort((first, second) => first - second),
    [blocked],
  );
  const state = useMemo(() => ({ blockedSteps, open_risk_modal }), [blockedSteps, open_risk_modal]);

  useEffect(() => {
    if (!panelOpen) return;
    const close_on_escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") set_panel_open(false);
    };
    window.addEventListener("keydown", close_on_escape);
    return () => window.removeEventListener("keydown", close_on_escape);
  }, [panelOpen]);

  return (
    <JsaRiskReporterContext.Provider value={reporter}>
      <JsaRiskStateContext.Provider value={state}>
        {children}

        <dialog
          ref={dialogRef}
          aria-labelledby="jsa-risk-title"
          className="m-auto w-[min(34rem,92vw)] rounded-xl border border-neutral-light p-0 text-brand-navy shadow-xl backdrop:bg-brand-navy/60"
        >
          <div className="p-6 text-sm">
            <h2 id="jsa-risk-title" className="mb-2 text-2xl uppercase text-red-800">{t("modalTitle")}</h2>
            <p className="mb-3 font-bold">
              {t("modalBody", { count: blockedSteps.length, steps: blockedSteps.join(", ") })}
            </p>
            <p className="mb-3">{t("modalInstructions")}</p>
            <div className="mb-4 rounded-lg border border-neutral-light bg-neutral-light/20 p-3">
              <CountermeasuresList />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => dialogRef.current?.close()} className={`${primaryButtonClass} bg-brand-navy! px-6`}>
                {t("understood")}
              </button>
              {blockedSteps.map((row) => (
                <a
                  key={row}
                  href={`#${get_jsa_step_anchor(row)}`}
                  onClick={() => dialogRef.current?.close()}
                  className="inline-flex min-h-11 items-center rounded-xl border border-brand-navy px-3 py-2 font-bold text-brand-navy hover:bg-neutral-light/40"
                >
                  {t("goToStep", { number: row })}
                </a>
              ))}
            </div>
          </div>
        </dialog>

        <div className="fixed right-4 bottom-4 z-30 flex flex-col items-end gap-2 print:hidden">
          {panelOpen && (
            <div
              id="jsa-countermeasures-panel"
              role="region"
              aria-label={t("countermeasuresTitle")}
              className="max-h-[70vh] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-neutral-light bg-white p-4 text-sm text-brand-navy shadow-xl"
            >
              <CountermeasuresList />
              <button type="button" onClick={() => set_panel_open(false)} className="mt-3 text-sm font-bold text-brand-navy underline">
                {t("close")}
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => set_panel_open((current) => !current)}
            aria-expanded={panelOpen}
            aria-controls="jsa-countermeasures-panel"
            title={t("floatingOpen")}
            className="inline-flex min-h-12 items-center gap-2 rounded-full bg-brand-navy px-4 py-2 text-sm font-bold text-white shadow-lg hover:bg-brand-navy-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-cyan"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
            <span>{t("floatingButton")}</span>
            <span className="sr-only">: {t("floatingOpen")}</span>
          </button>
        </div>
      </JsaRiskStateContext.Provider>
    </JsaRiskReporterContext.Provider>
  );
}
