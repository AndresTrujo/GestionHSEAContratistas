"use client";

import { useContext, useEffect, useState } from "react";
import { useTranslations } from "use-intl";
import { primaryButtonClass } from "@/components/administracion/estilos";
import { SectionCard } from "@/components/permisos/SectionCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { OfflineSignatureBox } from "./OfflineSignatureBox";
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
  /** Quien firma en el recuadro: el participante o ejecutante, o el autor del permiso. */
  signerName: string;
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
  const authorization: SignRow = {
    key: isJsa ? "executor" : (get_self_approval_role(capture.permitTypeSlug) ?? "executor"),
    label: isJsa ? t("executor") : t("authorization"),
    signerName: stored.package.actor.name,
  };
  const others: SignRow[] = [];
  // Participantes del JSA y ejecutantes de los demás permisos firman aquí, en el dispositivo del autor (D4).
  for (let position = 1; !isJsa && position <= 100; position += 1) {
    const tfs = values.get(`executorTfs${position}`);
    const name =
      values.get(`executor${position}`) ||
      (tfs ? stored.package.tfsEmployees.find((item) => item.employeeNumber === tfs)?.name : undefined);
    if (name) others.push({ key: `executor_participant_${position}`, label: name, signerName: name });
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
    if (name) others.push({ key: `participant_${position}`, label: name, signerName: name });
  }
  const signedKeys = new Set(capture.events.flatMap((event) => (event.type === "sign" ? [event.key] : [])));
  // Como en línea: en el JSA el responsable firma cuando ya firmaron todos los participantes.
  const waitingParticipants = isJsa && others.some((row) => !signedKeys.has(row.key));
  const authorizationSigned = signedKeys.has(authorization.key);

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

  // Igual que en línea: un recuadro por firma con su estado, la imagen, quién firmó y cuándo.
  const render_box = (row: SignRow, disabled = false) => {
    const event = [...capture.events].reverse().find((item) => item.type === "sign" && item.key === row.key);
    return (
      <OfflineSignatureBox
        key={row.key}
        label={row.label}
        description={disabled ? t("participantsFirst") : undefined}
        signature={event?.type === "sign" ? { image: event.image, signerName: row.signerName, signedAt: event.capturedAt } : null}
        disabled={disabled}
        resignLabel={t("resign")}
        on_confirm={(image) => sign(row.key, image)}
      />
    );
  };

  return (
    <>
      <PageHeader title={t("title")} subtitle={t("intro", { folio: capture.provisionalFolio })} />
      <div className="space-y-6">
        {others.length > 0 && (
          <SectionCard step={1} title={t("signersTitle")}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{others.map((row) => render_box(row))}</div>
          </SectionCard>
        )}
        <SectionCard step={others.length > 0 ? 2 : 1} title={authorization.label}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{render_box(authorization, waitingParticipants)}</div>
        </SectionCard>
        <p className="text-sm text-neutral-dark">{t("later")}</p>
        {!authorizationSigned && <p className="rounded-xl border border-brand-cyan bg-cyan-50 px-4 py-3 text-sm text-brand-navy">{t("authorizationRequired")}</p>}
        <button type="button" onClick={finish} disabled={!authorizationSigned} className={primaryButtonClass}>
          {t("finish")}
        </button>
      </div>
    </>
  );
}
