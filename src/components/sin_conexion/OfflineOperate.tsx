"use client";

import { useContext, useEffect, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "use-intl";
import { inputClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/components/administracion/estilos";
import { confinedClosingSignature, confinedGases, confinedReadingCount, confinedSlug } from "@/config/espacios_confinados";
import { heightsMaxExtensionHours, heightsSlug, heightsVerificationCount } from "@/config/trabajos_alturas";
import { hotWorkSlug, hotWorkVerificationCount } from "@/config/trabajos_calientes";
import { SectionCard } from "@/components/permisos/SectionCard";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { OfflineOwnerContext } from "./OfflineShell";
import { OfflineSignaturePad } from "./OfflineSignaturePad";
import { compute_content_hash } from "@/lib/sin_conexion/entradas";
import { get_offline_store } from "@/lib/sin_conexion/cliente/base_local";
import { add_capture_event, release_capture, type OfflineCapture } from "@/lib/sin_conexion/cliente/estados";
import { request_background_sync, run_sync } from "@/lib/sin_conexion/cliente/ejecutor";
import type { CaptureEvent } from "@/lib/sin_conexion/tipos";

/** Nombre del ejecutante en la posición dada: texto capturado o empleado/colaborador del paquete descargado. */
function find_executor_names(capture: OfflineCapture, packageEmployees: { employeeNumber: string; name: string }[]): string[] {
  const values = new Map(capture.entries);
  const names: string[] = [];
  for (let position = 1; position <= 100; position += 1) {
    const tfs = values.get(`executorTfs${position}`);
    const text = values.get(`executor${position}`);
    const name = text || (tfs ? packageEmployees.find((item) => item.employeeNumber === tfs)?.name : undefined);
    if (name) names[position - 1] = name;
  }
  return names;
}

/**
 * Operación del permiso en campo (alturas, calientes, confinados): verificaciones, lecturas de atmósfera,
 * entradas y salidas, inspección posterior y cierre. Cada acción es un evento con la hora del dispositivo que se
 * sube con la captura; el servidor aplica las mismas reglas que en línea y reporta lo que no pudo aplicar.
 */
export function OfflineOperate() {
  const t = useTranslations("offline.operate");
  const locale = useLocale();
  const { loading, stored } = useContext(OfflineOwnerContext);
  const [capture, set_capture] = useState<OfflineCapture | null | undefined>(undefined);
  const [error, set_error] = useState<string | null>(null);
  const [extension, set_extension] = useState({ hours: "", from: "", to: "" });

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("captura");
    if (!id) {
      set_capture(null);
      return;
    }
    void get_offline_store().then(async (store) => set_capture(await store.get_capture(id)));
  }, []);

  if (loading || capture === undefined) return null;
  const slug = capture?.permitTypeSlug;
  const supported = slug === heightsSlug || slug === hotWorkSlug || slug === confinedSlug;
  if (!stored || !capture || !supported || capture.status === "enviando" || capture.status === "rechazado") {
    return <p className="rounded-xl border border-neutral-light bg-white p-5 text-neutral-dark">{t("notAvailable")}</p>;
  }

  const executors = find_executor_names(capture, stored.package.tfsEmployees);
  const signedKeys = new Set(capture.events.flatMap((event) => (event.type === "sign" ? [event.key] : [])));

  const add = async (build: (now: string) => CaptureEvent | Promise<CaptureEvent>) => {
    set_error(null);
    try {
      const store = await get_offline_store();
      const current = await store.get_capture(capture.clientId);
      if (!current) return;
      const updated = add_capture_event(current, await build(new Date().toISOString()));
      await store.put_capture(updated);
      set_capture(updated);
    } catch {
      set_error(t("errorSave"));
    }
  };

  const sign = (key: string, image: string, extension?: { hours: number; from: string; to: string }) =>
    add(async (now) => ({
      eventId: crypto.randomUUID(),
      type: "sign",
      key,
      image,
      capturedAt: now,
      contentHash: await compute_content_hash(capture.entries),
      ...(extension ? { extension } : {}),
    }));

  const save_reading = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const values: Record<string, number> = {};
    for (const gas of confinedGases) values[gas.key] = Number(data.get(gas.key));
    if (Object.values(values).some((value) => !Number.isFinite(value) || value < 0)) {
      set_error(t("errorReading"));
      return;
    }
    await add((now) => ({ eventId: crypto.randomUUID(), type: "reading", values, capturedAt: now }));
    form.reset();
  };

  const upload = async () => {
    const store = await get_offline_store();
    const current = await store.get_capture(capture.clientId);
    if (current) await store.put_capture(release_capture(current));
    void request_background_sync();
    void run_sync().catch(() => null);
    window.location.assign("/sin-conexion/bandeja");
  };

  const extensionReady =
    Number.isInteger(Number(extension.hours)) &&
    Number(extension.hours) >= 1 &&
    Number(extension.hours) <= heightsMaxExtensionHours &&
    extension.from !== "" &&
    extension.to !== "";
  const verificationCount = slug === heightsSlug ? heightsVerificationCount : slug === hotWorkSlug ? hotWorkVerificationCount : 0;
  const readingsDone = capture.events.filter((event) => event.type === "reading").length;
  const moved = (position: number, kind: "entry" | "exit") =>
    capture.events.some((event) => event.type === "movement" && event.position === position && event.kind === kind);

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("intro", { folio: capture.result?.folio ?? capture.provisionalFolio })} />
      <div className="space-y-6">
      {error && <FormAlert>{error}</FormAlert>}

      {verificationCount > 0 && (
        <SectionCard title={t("verifications")}>
<div className="space-y-3">
          <ul className="divide-y divide-neutral-light/60">
            {Array.from({ length: verificationCount }, (_, index) => index + 1).map((position) => (
              <li key={position} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="font-bold text-brand-navy">{t("verification", { position })}</span>
                {signedKeys.has(`verification_${position}`) && <StatusBadge tone="success">{t("signed")}</StatusBadge>}
                <OfflineSignaturePad label={t("verification", { position })} buttonLabel={signedKeys.has(`verification_${position}`) ? t("resign") : t("sign")} on_confirm={(image) => sign(`verification_${position}`, image)} />
              </li>
            ))}
          </ul>
        </div>
</SectionCard>
      )}

      {slug === confinedSlug && (
        <>
          <SectionCard title={t("readings")}>
<div className="space-y-3">
            <p className="text-sm text-neutral-dark">{t("readingsCount", { count: readingsDone, max: confinedReadingCount - 1 })}</p>
            <form onSubmit={save_reading} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {confinedGases.map((gas) => (
                <div key={gas.key}>
                  <label htmlFor={`gas-${gas.key}`} className={labelClass}>{`${t(`gases.${gas.key}`)} · ${gas.limitLabel}`}</label>
                  <input id={`gas-${gas.key}`} name={gas.key} type="number" min={0} step="any" required className={inputClass} />
                </div>
              ))}
              <div className="sm:col-span-2 lg:col-span-4">
                <button type="submit" className={primaryButtonClass}>{t("saveReading")}</button>
              </div>
            </form>
          </div>
</SectionCard>

          <SectionCard title={t("movements")}>
<div className="space-y-3">
            <p className="text-sm text-neutral-dark">{t("movementsHint")}</p>
            <ul className="divide-y divide-neutral-light/60">
              {executors.map((name, index) => {
                const position = index + 1;
                return name ? (
                  <li key={position} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <span className="font-bold text-brand-navy">{position}. {name}</span>
                    <span className="flex gap-2">
                      <button type="button" disabled={moved(position, "entry")} onClick={() => void add((now) => ({ eventId: crypto.randomUUID(), type: "movement", position, kind: "entry", capturedAt: now }))} className={secondaryButtonClass}>
                        {moved(position, "entry") ? t("entered") : t("entry")}
                      </button>
                      <button type="button" disabled={moved(position, "exit")} onClick={() => void add((now) => ({ eventId: crypto.randomUUID(), type: "movement", position, kind: "exit", capturedAt: now }))} className={secondaryButtonClass}>
                        {moved(position, "exit") ? t("exited") : t("exit")}
                      </button>
                    </span>
                  </li>
                ) : null;
              })}
            </ul>
          </div>
</SectionCard>

          <SectionCard title={t("closing")}>
<div className="space-y-3">
            <p className="text-sm text-neutral-dark">{t("closingHint")}</p>
            <OfflineSignaturePad label={t("closing")} buttonLabel={signedKeys.has(confinedClosingSignature.key) ? t("resign") : t("sign")} on_confirm={(image) => sign(confinedClosingSignature.key, image)} />
          </div>
</SectionCard>
        </>
      )}

      {slug === heightsSlug && (
        <SectionCard title={t("closeTitle")}>
<div className="space-y-3">
          <button type="button" disabled={capture.events.some((event) => event.type === "close")} onClick={() => void add((now) => ({ eventId: crypto.randomUUID(), type: "close", capturedAt: now }))} className={secondaryButtonClass}>
            {capture.events.some((event) => event.type === "close") ? t("closeDone") : t("close")}
          </button>
        </div>
</SectionCard>
      )}

      {slug === heightsSlug && (
        <SectionCard title={t("extensionTitle")}>
<div className="space-y-3">
          <p className="text-sm text-neutral-dark">{t("extensionHint", { max: heightsMaxExtensionHours })}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="ext-hours" className={labelClass}>{t("extensionHours")}</label>
              <input id="ext-hours" type="number" min={1} max={heightsMaxExtensionHours} value={extension.hours} onChange={(event) => set_extension({ ...extension, hours: event.target.value })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="ext-from" className={labelClass}>{t("extensionFrom")}</label>
              <input id="ext-from" type="time" value={extension.from} onChange={(event) => set_extension({ ...extension, from: event.target.value })} className={inputClass} />
            </div>
            <div>
              <label htmlFor="ext-to" className={labelClass}>{t("extensionTo")}</label>
              <input id="ext-to" type="time" value={extension.to} onChange={(event) => set_extension({ ...extension, to: event.target.value })} className={inputClass} />
            </div>
          </div>
          {extensionReady ? (
            <OfflineSignaturePad
              label={t("extensionTitle")}
              buttonLabel={signedKeys.has("extension") ? t("resign") : t("sign")}
              on_confirm={(image) => sign("extension", image, { hours: Number(extension.hours), from: extension.from, to: extension.to })}
            />
          ) : (
            <p className="text-sm text-neutral-dark">{t("extensionIncomplete")}</p>
          )}
        </div>
</SectionCard>
      )}

      {slug === hotWorkSlug && (
        <SectionCard title={t("postInspection")}>
<div className="space-y-3">
          <p className="text-sm text-neutral-dark">{t("postInspectionHint")}</p>
          <span className="flex gap-2">
            {(["yes", "no"] as const).map((result) => (
              <button key={result} type="button" disabled={capture.events.some((event) => event.type === "post_inspection")} onClick={() => void add((now) => ({ eventId: crypto.randomUUID(), type: "post_inspection", result, capturedAt: now }))} className={secondaryButtonClass}>
                {t(`inspection.${result}`)}
              </button>
            ))}
          </span>
        </div>
</SectionCard>
      )}

      {capture.events.length > 0 && (
        <SectionCard title={t("recorded")}>
          <ul className="space-y-1 text-sm text-neutral-dark">
            {capture.events.map((event) => (
              <li key={event.eventId}>
                {new Date(event.capturedAt).toLocaleString(locale)} · {t(`eventTypes.${event.type}`)}
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <button type="button" onClick={upload} className={primaryButtonClass}>
        {t("upload")}
      </button>
      </div>
    </>
  );
}
