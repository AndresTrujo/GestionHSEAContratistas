"use client";

import { useTranslations } from "use-intl";
import { revoke_offline_device } from "@/lib/sin_conexion/acciones";

/** Revoca un dispositivo sin conexión; pide confirmación y el servidor vuelve a validar el permiso. */
export function RevokeDeviceButton({ deviceId }: { deviceId: string }) {
  const t = useTranslations("admin.offlineDevices");
  return (
    <form
      action={revoke_offline_device}
      onSubmit={(event) => {
        if (!window.confirm(t("revokeConfirm"))) event.preventDefault();
      }}
    >
      <input type="hidden" name="deviceId" value={deviceId} />
      <button
        type="submit"
        className="inline-flex min-h-10 items-center rounded-lg border border-red-700 px-3 py-1.5 text-sm font-bold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
      >
        {t("revoke")}
      </button>
    </form>
  );
}
