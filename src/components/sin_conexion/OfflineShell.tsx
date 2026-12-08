"use client";

import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { OfflineSync } from "./OfflineSync";
import { get_offline_store, inboxChangedEvent, type StoredPackage } from "@/lib/sin_conexion/cliente/base_local";
import { get_upload_queue } from "@/lib/sin_conexion/cliente/estados";

interface OfflineOwner {
  loading: boolean;
  stored: StoredPackage | null;
  pendingCount: number;
  reload: () => void;
}

export const OfflineOwnerContext = createContext<OfflineOwner>({ loading: true, stored: null, pendingCount: 0, reload: () => undefined });

function ConnectionDot() {
  const t = useTranslations("offline.shell");
  const [online, set_online] = useState(true);
  useEffect(() => {
    const update = () => set_online(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return (
    <span className="inline-flex items-center gap-1.5 text-sm" role="status">
      <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${online ? "bg-brand-green" : "bg-neutral-light"}`} />
      {online ? t("online") : t("offline")}
    </span>
  );
}

/** Marco de las pantallas sin conexión: no usa la sesión del servidor, sino el paquete guardado en el dispositivo. */
export function OfflineShell({ children }: { children: ReactNode }) {
  const t = useTranslations("offline.shell");
  const [state, set_state] = useState<{ loading: boolean; stored: StoredPackage | null; pendingCount: number }>({
    loading: true,
    stored: null,
    pendingCount: 0,
  });

  const reload = useCallback(() => {
    void (async () => {
      const store = await get_offline_store();
      const employeeNumber = await store.get_active_employee();
      if (!employeeNumber) {
        set_state({ loading: false, stored: null, pendingCount: 0 });
        return;
      }
      const stored = await store.get_package(employeeNumber);
      const pending = get_upload_queue(await store.list_captures(employeeNumber)).length;
      set_state({ loading: false, stored, pendingCount: pending });
    })();
  }, []);

  useEffect(() => {
    reload();
    window.addEventListener(inboxChangedEvent, reload);
    return () => window.removeEventListener(inboxChangedEvent, reload);
  }, [reload]);

  const value = useMemo(() => ({ ...state, reload }), [state, reload]);
  const links = [
    { href: "/sin-conexion", label: t("home") },
    { href: "/sin-conexion/jsa/nuevo", label: t("newJsa") },
    { href: "/sin-conexion/bandeja", label: t("inbox") },
  ];

  return (
    <OfflineOwnerContext.Provider value={value}>
      <div className="min-h-screen bg-neutral-light/15">
        <header className="bg-brand-navy text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-display text-xl uppercase">{t("title")}</p>
              {state.stored && <p className="text-sm text-neutral-light">{t("owner", { name: state.stored.package.actor.name })}</p>}
            </div>
            <div className="flex items-center gap-4">
              {state.pendingCount > 0 && (
                <span className="rounded-full bg-brand-cyan px-3 py-1 text-sm font-bold text-brand-navy">{t("pending", { count: state.pendingCount })}</span>
              )}
              <ConnectionDot />
            </div>
          </div>
          <nav className="mx-auto flex max-w-6xl flex-wrap gap-2 px-4 pb-3">
            {links.map((link) => (
              // Enlace de documento completo: el service worker sirve la página guardada aunque no haya red.
              <a key={link.href} href={link.href} className="rounded-lg px-3 py-1.5 text-sm font-bold hover:bg-brand-navy-alt">
                {link.label}
              </a>
            ))}
            <a href="/inicio" className="ml-auto rounded-lg px-3 py-1.5 text-sm hover:bg-brand-navy-alt">
              {t("backToApp")}
            </a>
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <OfflineSync />
      </div>
    </OfflineOwnerContext.Provider>
  );
}
