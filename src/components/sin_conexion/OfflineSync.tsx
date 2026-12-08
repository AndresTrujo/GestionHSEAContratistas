"use client";

import { useEffect } from "react";
import { useLocale } from "use-intl";
import { inboxChangedEvent } from "@/lib/sin_conexion/cliente/base_local";
import { refresh_if_needed, request_background_sync, run_sync } from "@/lib/sin_conexion/cliente/ejecutor";

interface OfflineSyncProps {
  /** Empleado de la sesión actual, para mantener al día su paquete; sin él (pantallas sin conexión) solo sincroniza. */
  sessionEmployee?: string;
}

/** Sin interfaz: dispara la sincronización al abrir, al volver la red, al volver a la pestaña y por el service worker. */
export function OfflineSync({ sessionEmployee }: OfflineSyncProps) {
  const locale = useLocale();

  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      if (!cancelled) void run_sync().catch(() => null);
    };
    const on_visible = () => {
      if (document.visibilityState === "visible") sync();
    };
    const on_message = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type === "sync-bandeja") sync();
    };
    const on_inbox = () => void request_background_sync();

    if (sessionEmployee) void refresh_if_needed(locale, sessionEmployee).catch(() => null);
    sync();
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", on_visible);
    navigator.serviceWorker?.addEventListener("message", on_message);
    window.addEventListener(inboxChangedEvent, on_inbox);
    return () => {
      cancelled = true;
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", on_visible);
      navigator.serviceWorker?.removeEventListener("message", on_message);
      window.removeEventListener(inboxChangedEvent, on_inbox);
    };
  }, [locale, sessionEmployee]);

  return null;
}
