"use client";

import { useContext } from "react";
import { useTranslations } from "use-intl";
import { OfflinePermitForm, type OfflinePermitSlug } from "./OfflinePermitForm";
import { OfflineOwnerContext } from "./OfflineShell";
import { get_offline_store } from "@/lib/sin_conexion/cliente/base_local";
import { create_capture, make_provisional_folio } from "@/lib/sin_conexion/cliente/estados";
import type { CaptureEntry } from "@/lib/sin_conexion/entradas";

const folioPrefixBySlug: Record<OfflinePermitSlug, string> = {
  "trabajos-en-alturas": "TA",
  "trabajos-calientes": "TC",
  "espacios-confinados": "EC",
};

/** Captura sin conexión de alturas, trabajos calientes o espacios confinados: guarda y pasa a la pantalla de firmas. */
export function OfflineNewPermit({ slug }: { slug: OfflinePermitSlug }) {
  const t = useTranslations("offline.newJsa");
  const { loading, stored } = useContext(OfflineOwnerContext);
  if (loading) return null;
  if (!stored) return <p className="rounded-xl border border-neutral-light bg-white p-5 text-neutral-dark">{t("noPackage")}</p>;
  const offlinePackage = stored.package;

  const save = async (entries: CaptureEntry[]) => {
    const store = await get_offline_store();
    const employeeNumber = offlinePackage.actor.employeeNumber;
    const deviceId = await store.get_device_id();
    const sequence = await store.next_sequence(employeeNumber);
    const clientId = crypto.randomUUID();
    await store.put_capture({
      ...create_capture({
        clientId,
        permitTypeSlug: slug,
        employeeNumber,
        deviceId,
        capturedAt: new Date().toISOString(),
        provisionalFolio: make_provisional_folio(folioPrefixBySlug[slug], deviceId, sequence),
        dataVersion: offlinePackage.dataVersion,
        entries,
        offlineGrant: offlinePackage.offlineGrant,
      }),
      hold: true,
    });
    window.location.assign(`/sin-conexion/firmar?captura=${encodeURIComponent(clientId)}`);
  };

  return <OfflinePermitForm slug={slug} offlinePackage={offlinePackage} on_save={save} />;
}
