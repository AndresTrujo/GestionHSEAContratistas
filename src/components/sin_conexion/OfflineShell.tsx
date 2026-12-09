"use client";

import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
  const n = useTranslations("nav");
  const p = useTranslations("permits");
  const pathname = usePathname();
  const [menuOpen, set_menu_open] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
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

  // El menú se cierra con Escape, al tocar fuera y al cambiar de página.
  useEffect(() => {
    if (!menuOpen) return;
    const close_on_outside = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) set_menu_open(false);
    };
    const close_on_escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") set_menu_open(false);
    };
    document.addEventListener("mousedown", close_on_outside);
    document.addEventListener("keydown", close_on_escape);
    return () => {
      document.removeEventListener("mousedown", close_on_outside);
      document.removeEventListener("keydown", close_on_escape);
    };
  }, [menuOpen]);
  useEffect(() => set_menu_open(false), [pathname]);

  const value = useMemo(() => ({ ...state, reload }), [state, reload]);
  // Capturas disponibles sin conexión; los nombres salen del catálogo de permisos.
  const captureLinks = [
    { href: "/sin-conexion/jsa/nuevo", name: p("types.analisis-seguridad-jsa.name") },
    { href: "/sin-conexion/alturas/nuevo", name: p("types.trabajos-en-alturas.name") },
    { href: "/sin-conexion/caliente/nuevo", name: p("types.trabajos-calientes.name") },
    { href: "/sin-conexion/confinado/nuevo", name: p("types.espacios-confinados.name") },
  ];

  const is_active = (href: string) => (href === "/sin-conexion" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  const itemBase = "flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 text-sm font-bold transition focus-visible:outline-brand-navy";
  const get_item_class = (href: string) => `${itemBase} ${is_active(href) ? "bg-brand-navy text-white" : "text-brand-navy hover:bg-neutral-light/30"}`;

  return (
    <OfflineOwnerContext.Provider value={value}>
      <div className="min-h-screen bg-neutral-light/15">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-bold focus:text-brand-navy"
        >
          {c("skipToContent")}
        </a>
        <header ref={headerRef} className="sticky top-0 z-30 bg-brand-navy text-white shadow-md">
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
              <button
                type="button"
                onClick={() => set_menu_open((current) => !current)}
                aria-expanded={menuOpen}
                aria-controls="menu-sin-conexion"
                aria-haspopup="true"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/40 px-3 text-sm font-bold text-white hover:bg-white/10 focus-visible:outline-white"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
                </svg>
                {n("menu")}
              </button>
            </div>
          </div>
          <nav
            id="menu-sin-conexion"
            aria-label={t("title")}
            hidden={!menuOpen}
            className="absolute right-4 top-full z-40 mt-1 max-h-[calc(100vh-5rem)] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-neutral-light bg-white p-2 text-brand-navy shadow-xl"
          >
            {/* Enlaces de documento completo: el service worker sirve la página guardada aunque no haya red. */}
            <a href="/sin-conexion" aria-current={pathname === "/sin-conexion" ? "page" : undefined} className={get_item_class("/sin-conexion")}>
              {t("menuHome")}
            </a>
            <p className="px-3 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-neutral-dark">{t("newGroup")}</p>
            {captureLinks.map((link) => (
              <a key={link.href} href={link.href} aria-current={is_active(link.href) ? "page" : undefined} className={get_item_class(link.href)}>
                {link.name}
              </a>
            ))}
            <div className="my-2 border-t border-neutral-light" />
            <a href="/sin-conexion/bandeja" aria-current={is_active("/sin-conexion/bandeja") ? "page" : undefined} className={get_item_class("/sin-conexion/bandeja")}>
              {t("inbox")}
              {state.pendingCount > 0 && (
                <span className="rounded-full bg-brand-green px-2 py-0.5 text-xs font-bold text-white">{state.pendingCount}</span>
              )}
            </a>
            <div className="my-2 border-t border-neutral-light" />
            <a href="/inicio" className={`${itemBase} border border-brand-navy text-brand-navy hover:bg-neutral-light/30`}>
              {t("backToOnline")}
            </a>
          </nav>
        </header>
        <main id="contenido" className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        <OfflineSync />
      </div>
    </OfflineOwnerContext.Provider>
  );
}
