"use client";

import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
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

function ConnectionStatus() {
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
    <span role="status" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/40 px-3 text-sm font-bold">
      <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${online ? "bg-brand-green" : "bg-brand-cyan"}`} />
      {online ? t("online") : t("offline")}
    </span>
  );
}

/** Marco de las pantallas sin conexión: no usa la sesión del servidor, sino el paquete guardado en el dispositivo. */
export function OfflineShell({ children }: { children: ReactNode }) {
  const t = useTranslations("offline.shell");
  const c = useTranslations("common");
  const pathname = usePathname();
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

  const is_active = (href: string) => (href === "/sin-conexion" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  const linkBase = "inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-bold transition focus-visible:outline-white md:min-h-10";

  return (
    <OfflineOwnerContext.Provider value={value}>
      <div className="min-h-screen bg-neutral-light/15">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-bold focus:text-brand-navy"
        >
          {c("skipToContent")}
        </a>
        <header className="sticky top-0 z-30 bg-brand-navy text-white shadow-md">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-2">
            <a href="/sin-conexion" className="mr-2 flex min-w-0 items-center gap-3 font-display text-lg uppercase leading-tight focus-visible:outline-white sm:text-xl">
              {/* El logotipo es azul marino: va sobre una placa blanca para contrastar con el encabezado. */}
              <span className="flex shrink-0 items-center rounded-md bg-white px-2 py-1">
                {/* Imagen directa: el optimizador de next/image no está disponible sin conexión. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logos/tfs.png" alt={c("tfsLogo")} width={360} height={143} className="h-7 w-auto sm:h-8" />
              </span>
              <span className="min-w-0">
                {t.rich("brand", { accent: (chunks) => <span className="text-brand-cyan">{chunks}</span> })}
                {state.stored && <span className="block font-sans text-xs normal-case text-brand-cyan">{t("owner", { name: state.stored.package.actor.name })}</span>}
              </span>
            </a>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {state.pendingCount > 0 && (
                <span className="inline-flex min-h-10 items-center rounded-lg bg-brand-green px-3 text-sm font-bold text-white">{t("pending", { count: state.pendingCount })}</span>
              )}
              <ConnectionStatus />
            </div>
          </div>
          <nav aria-label={t("title")} className="mx-auto flex max-w-6xl flex-wrap gap-2 px-4 pb-3">
            {links.map((link) => (
              // Enlace de documento completo: el service worker sirve la página guardada aunque no haya red.
              <a
                key={link.href}
                href={link.href}
                aria-current={is_active(link.href) ? "page" : undefined}
                className={`${linkBase} ${is_active(link.href) ? "bg-white/15 text-white" : "text-white/85 hover:bg-white/10 hover:text-white"}`}
              >
                {link.label}
              </a>
            ))}
            <a href="/inicio" className={`${linkBase} ml-auto border border-white/40 text-white hover:bg-white/10`}>
              {t("backToApp")}
            </a>
          </nav>
        </header>
        <main id="contenido" className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <OfflineSync />
      </div>
    </OfflineOwnerContext.Provider>
  );
}
