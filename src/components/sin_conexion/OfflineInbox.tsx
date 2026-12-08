"use client";

import { useCallback, useContext, useEffect, useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { primaryButtonClass, secondaryButtonClass } from "@/components/administracion/estilos";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type BadgeTone } from "@/components/ui/StatusBadge";
import { jsaSlug } from "@/config/jsa";
import { OfflineOwnerContext } from "./OfflineShell";
import { get_offline_store, inboxChangedEvent } from "@/lib/sin_conexion/cliente/base_local";
import type { CaptureStatus, OfflineCapture } from "@/lib/sin_conexion/cliente/estados";
import { run_sync } from "@/lib/sin_conexion/cliente/ejecutor";

const knownErrors = [
  "network",
  "server_error",
  "session_required",
  "certifications",
  "device_revoked",
  "grant_invalid",
  "not_allowed",
  "invalid_content",
  "clock_invalid",
  "content_mismatch",
  "order",
  "expired",
  "status",
  "unfit",
  "atmosphere",
  "inside",
  "readings_full",
  "reading",
  "already_signed",
  "key_unsupported",
  "event_unsupported",
  "role",
  "extension",
] as const;

function is_known_error(code: string): code is (typeof knownErrors)[number] {
  return (knownErrors as readonly string[]).includes(code);
}

const newPathBySlug: Record<string, string> = {
  "trabajos-en-alturas": "/sin-conexion/alturas/nuevo",
  "trabajos-calientes": "/sin-conexion/caliente/nuevo",
  "espacios-confinados": "/sin-conexion/confinado/nuevo",
};

/** El JSA se corrige y reenvía; los demás permisos se capturan de nuevo (el rechazo se descarta). */
function edit_href(capture: OfflineCapture): string {
  return capture.permitTypeSlug === jsaSlug
    ? `/sin-conexion/jsa/nuevo?editar=${encodeURIComponent(capture.clientId)}`
    : (newPathBySlug[capture.permitTypeSlug] ?? "/sin-conexion");
}

const statusTone: Record<CaptureStatus, BadgeTone> = {
  pendiente: "warning",
  enviando: "info",
  sincronizado: "success",
  con_observaciones: "warning",
  rechazado: "danger",
};

/** Bandeja de salida: capturas del dispositivo con su estado y la subida manual. */
export function OfflineInbox() {
  const t = useTranslations("offline.inbox");
  const o = useTranslations("offline.summary");
  const locale = useLocale();
  const { loading, stored } = useContext(OfflineOwnerContext);
  const [captures, set_captures] = useState<OfflineCapture[]>([]);
  const [syncing, set_syncing] = useState(false);
  const [sessionRequired, set_session_required] = useState(false);
  const employeeNumber = stored?.employeeNumber ?? null;

  const load = useCallback(async () => {
    if (!employeeNumber) return;
    const store = await get_offline_store();
    set_captures(await store.list_captures(employeeNumber));
  }, [employeeNumber]);

  useEffect(() => {
    void load();
    window.addEventListener(inboxChangedEvent, load);
    return () => window.removeEventListener(inboxChangedEvent, load);
  }, [load]);

  if (loading) return null;
  if (!stored) return <p className="rounded-xl border border-neutral-light bg-white p-5 text-neutral-dark">{t("empty")}</p>;

  const sync_now = async () => {
    set_syncing(true);
    const summary = await run_sync().catch(() => null);
    set_syncing(false);
    set_session_required(summary?.sessionRequired === true);
    await load();
  };

  const discard = async (clientId: string) => {
    const store = await get_offline_store();
    await store.delete_capture(clientId);
  };

  const describe_error = (code: string): string => (is_known_error(code) ? t(`errors.${code}`) : t("errorGeneric", { code }));

  return (
    <>
      <PageHeader
        title={t("title")}
        actions={
          <button type="button" onClick={sync_now} disabled={syncing} className={primaryButtonClass}>
            {syncing ? t("syncing") : t("syncNow")}
          </button>
        }
      />
      {sessionRequired && (
        <p role="alert" className="mb-4 rounded-xl border border-brand-cyan bg-cyan-50 px-4 py-3 text-sm text-brand-navy">
          {t("sessionRequired")}{" "}
          <a className="font-bold underline" href="/login?next=/sin-conexion/bandeja">
            {t("login")}
          </a>
        </p>
      )}
      {captures.length === 0 ? (
        <p className="rounded-xl border border-neutral-light bg-white p-5 text-neutral-dark">{t("empty")}</p>
      ) : (
        <ul className="space-y-4">
          {captures.map((capture) => {
            const rejectedEvents = (capture.result?.events ?? []).filter((event) => event.result === "rechazado");
            return (
              <li key={capture.clientId} className="rounded-xl border border-neutral-light bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-xl uppercase leading-tight">
                      {capture.permitTypeSlug === jsaSlug ? (
                        // Enlace de documento completo: el service worker sirve la página guardada sin red.
                        <a className="hover:underline" href={`/sin-conexion/resumen?captura=${encodeURIComponent(capture.clientId)}`}>
                          {t("folio", { folio: capture.result?.folio ?? capture.provisionalFolio })}
                        </a>
                      ) : (
                        t("folio", { folio: capture.result?.folio ?? capture.provisionalFolio })
                      )}
                    </h2>
                    <p className="text-sm text-neutral-dark">{t("captured", { date: new Date(capture.capturedAt).toLocaleString(locale) })}</p>
                  </div>
                  <StatusBadge tone={statusTone[capture.status]}>{t(`status.${capture.status}`)}</StatusBadge>
                </div>
                {capture.lastError && <p role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-bold text-red-900">{describe_error(capture.lastError)}</p>}
                {capture.status === "pendiente" && capture.attempts > 0 && <p className="mt-2 text-sm text-neutral-dark">{t("attempts", { count: capture.attempts })}</p>}
                {rejectedEvents.length > 0 && (
                  <div className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">
                    <p className="font-bold">{t("eventsIssues")}</p>
                    <ul className="list-disc pl-5">
                      {rejectedEvents.map((event) => (
                        <li key={event.eventId}>{describe_error(event.errorCode ?? "unknown")}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {capture.events.length > 0 && <p className="mt-2 text-sm text-neutral-dark">{t("signaturesCount", { count: capture.events.length })}</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  {capture.permitTypeSlug === jsaSlug && (
                    <a className={secondaryButtonClass} href={`/sin-conexion/resumen?captura=${encodeURIComponent(capture.clientId)}`}>
                      {o("view")}
                    </a>
                  )}
                  {capture.permitTypeSlug !== jsaSlug && capture.status !== "rechazado" && capture.status !== "enviando" && (
                    <a className={secondaryButtonClass} href={`/sin-conexion/operar?captura=${encodeURIComponent(capture.clientId)}`}>
                      {t("operate")}
                    </a>
                  )}
                  {capture.status === "pendiente" && capture.hold && (
                    <a className={primaryButtonClass} href={`/sin-conexion/firmar?captura=${encodeURIComponent(capture.clientId)}`}>
                      {t("continueSigning")}
                    </a>
                  )}
                  {capture.status === "rechazado" && (
                    <>
                      <a className={primaryButtonClass} href={edit_href(capture)}>
                        {capture.permitTypeSlug === jsaSlug ? t("editResend") : t("captureAgain")}
                      </a>
                      <button type="button" className={secondaryButtonClass} onClick={() => void discard(capture.clientId)}>
                        {t("discard")}
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
