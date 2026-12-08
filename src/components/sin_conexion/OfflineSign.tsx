"use client";

import { useContext, useEffect, useState } from "react";
import { useTranslations } from "use-intl";
import { primaryButtonClass } from "@/components/administracion/estilos";
import { OfflineSignaturePad } from "./OfflineSignaturePad";
import { OfflineOwnerContext } from "./OfflineShell";
import { get_self_approval_role } from "@/config/tipos_permiso";
import { jsaSlug } from "@/config/jsa";
import { compute_content_hash } from "@/lib/sin_conexion/entradas";
import { get_offline_store } from "@/lib/sin_conexion/cliente/base_local";
import { add_sign_event, release_capture, type OfflineCapture } from "@/lib/sin_conexion/cliente/estados";
import { request_background_sync, run_sync } from "@/lib/sin_conexion/cliente/ejecutor";

interface SignRow {
  key: string;
  label: string;
}

/** Pantalla de firmas de una captura (`?captura=<clientId>`): el autor firma y recaba las de los participantes en su dispositivo (D4). */
export function OfflineSign() {
  const t = useTranslations("offline.sign");
  const { loading, stored } = useContext(OfflineOwnerContext);
  const [capture, set_capture] = useState<OfflineCapture | null | undefined>(undefined);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("captura");
    if (!id) {
      set_capture(null);
      return;
    }
    void get_offline_store().then(async (store) => set_capture(await store.get_capture(id)));
  }, []);

  if (loading || capture === undefined) return null;
  if (!stored || !capture || capture.status !== "pendiente") {
    return <p className="rounded-xl border border-neutral-light bg-white p-5 text-neutral-dark">{t("notAvailable")}</p>;
  }

  const values = new Map(capture.entries);
  const isJsa = capture.permitTypeSlug === jsaSlug;
  const rows: SignRow[] = [{ key: isJsa ? "executor" : (get_self_approval_role(capture.permitTypeSlug) ?? "executor"), label: isJsa ? t("executor") : t("authorization") }];
  // Participantes del JSA y ejecutantes de los demás permisos firman aquí, en el dispositivo del autor (D4).
  for (let position = 1; !isJsa && position <= 100; position += 1) {
    const tfs = values.get(`executorTfs${position}`);
    const name =
      values.get(`executor${position}`) ||
      (tfs ? stored.package.tfsEmployees.find((item) => item.employeeNumber === tfs)?.name : undefined);
    if (name) rows.push({ key: `executor_participant_${position}`, label: t("executorRow", { position, name }) });
  }
  for (let position = 1; isJsa && position <= 100; position += 1) {
    const employeeNumber = values.get(`participantEmployee${position}`);
    const staffId = values.get(`participantStaff${position}`);
    const providerId = Number(values.get("providerId") ?? "");
    const name =
      values.get(`participant${position}Name`) ||
      (employeeNumber ? stored.package.tfsEmployees.find((item) => item.employeeNumber === employeeNumber)?.name : undefined) ||
      (staffId
        ? stored.package.providers.find((item) => item.id === providerId)?.staff.find((item) => String(item.id) === staffId)?.name
        : undefined);
    if (name) rows.push({ key: `participant_${position}`, label: t("participant", { position, name }) });
  }
  const signedKeys = new Set(capture.events.flatMap((event) => (event.type === "sign" ? [event.key] : [])));

  const sign = async (key: string, image: string) => {
    const store = await get_offline_store();
    const current = await store.get_capture(capture.clientId);
    if (!current) return;
    const updated = add_sign_event(current, {
      eventId: crypto.randomUUID(),
      type: "sign",
      key,
      image,
      capturedAt: new Date().toISOString(),
      contentHash: await compute_content_hash(current.entries),
    });
    await store.put_capture(updated);
    set_capture(updated);
  };

  const finish = async () => {
    const store = await get_offline_store();
    const current = await store.get_capture(capture.clientId);
    if (current) await store.put_capture(release_capture(current));
    void request_background_sync();
    void run_sync().catch(() => null);
    window.location.assign("/sin-conexion/bandeja");
  };

  return (
    <div className="space-y-4">
      <h1 className="text-4xl uppercase">{t("title")}</h1>
      <p className="text-neutral-dark">{t("intro", { folio: capture.provisionalFolio })}</p>
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={row.key} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-light bg-white p-4">
            <span className="font-bold text-brand-navy">{row.label}</span>
            {signedKeys.has(row.key) ? (
              <span className="font-bold text-brand-green">{t("signed")}</span>
            ) : null}
            <OfflineSignaturePad
              label={row.label}
              buttonLabel={signedKeys.has(row.key) ? t("resign") : t("sign")}
              on_confirm={(image) => sign(row.key, image)}
            />
          </li>
        ))}
      </ul>
      <p className="text-sm text-neutral-dark">{t("later")}</p>
      <button type="button" onClick={finish} className={primaryButtonClass}>
        {t("finish")}
      </button>
    </div>
  );
}
