"use client";

import { useContext, useEffect, useState } from "react";
import { useTranslations } from "use-intl";
import { OfflineJsaForm } from "./OfflineJsaForm";
import { OfflineOwnerContext } from "./OfflineShell";
import { jsaSlug } from "@/config/jsa";
import type { CaptureEntry } from "@/lib/sin_conexion/entradas";
import { get_offline_store } from "@/lib/sin_conexion/cliente/base_local";
import { create_capture, make_provisional_folio, resubmit_rejected } from "@/lib/sin_conexion/cliente/estados";

/** Pantalla de captura del JSA sin conexión: crea la captura, o corrige una rechazada (`?editar=<clientId>`). */
export function OfflineNewJsa() {
  const t = useTranslations("offline.newJsa");
  const { loading, stored } = useContext(OfflineOwnerContext);
  const [editId, set_edit_id] = useState<string | null | undefined>(undefined);
  const [initialEntries, set_initial_entries] = useState<CaptureEntry[] | null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("editar");
    set_edit_id(id);
    if (!id) return;
    void get_offline_store().then(async (store) => {
      const capture = await store.get_capture(id);
      if (capture && capture.status === "rechazado") set_initial_entries(capture.entries);
    });
  }, []);

  if (loading || editId === undefined) return null;
  if (!stored) return <p className="rounded-xl border border-neutral-light bg-white p-5 text-neutral-dark">{t("noPackage")}</p>;
  const offlinePackage = stored.package;

  const save = async (entries: CaptureEntry[]) => {
    const store = await get_offline_store();
    const employeeNumber = offlinePackage.actor.employeeNumber;
    let clientId = editId;
    if (editId) {
      const previous = await store.get_capture(editId);
      if (previous) {
        await store.put_capture({ ...resubmit_rejected(previous, entries), offlineGrant: offlinePackage.offlineGrant });
      }
    } else {
      const deviceId = await store.get_device_id();
      const sequence = await store.next_sequence(employeeNumber);
      clientId = crypto.randomUUID();
      await store.put_capture({
        ...create_capture({
          clientId,
          permitTypeSlug: jsaSlug,
          employeeNumber,
          deviceId,
          capturedAt: new Date().toISOString(),
          provisionalFolio: make_provisional_folio("JSA", deviceId, sequence),
          dataVersion: offlinePackage.dataVersion,
          entries,
          offlineGrant: offlinePackage.offlineGrant,
        }),
        hold: true,
      });
    }
    // Se recaban las firmas antes de subir; "Terminar y subir" libera la captura. Documento completo: la pantalla
    // se sirve desde la caché del service worker aunque no haya red.
    window.location.assign(`/sin-conexion/firmar?captura=${encodeURIComponent(clientId ?? "")}`);
  };

  return <OfflineJsaForm offlinePackage={offlinePackage} initialEntries={initialEntries} on_save={save} />;
}
