"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { IdentityBadge, type Identity } from "./IdentityBadge";

export interface NavItem {
  href: string;
  label: string;
}

interface MainNavProps {
  items: NavItem[];
  /** Quién inició sesión; se muestra al inicio del menú. */
  identity: Identity;
  /** Idioma y notificaciones: van dentro del menú para que el encabezado no se ensanche. */
  tools: ReactNode;
}

/** Cada opción centra su texto dentro de su propio recuadro. */
const linkBase =
  "flex min-h-11 items-center justify-center rounded-lg px-4 text-center text-sm font-bold transition focus-visible:outline-white md:min-h-10";

/**
 * Navegación principal: menú hamburguesa en todos los tamaños (en celulares ocupa el ancho; desde md es un panel
 * alineado a la derecha). Marca la sección actual (aria-current) y se cierra al elegir una opción, al hacer clic
 * fuera o con Escape. En la pantalla de inicio no se muestran las secciones (ahí las tarjetas ya son la
 * navegación), pero el menú sigue disponible por la identidad, el idioma y las notificaciones.
 */
export function MainNav({ items, identity, tools }: MainNavProps) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const [open, set_open] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const showItems = pathname !== "/inicio";

  useEffect(() => {
    if (!open) return;
    function close_on_outside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) set_open(false);
    }
    function close_on_escape(event: KeyboardEvent) {
      if (event.key === "Escape") set_open(false);
    }
    document.addEventListener("mousedown", close_on_outside);
    document.addEventListener("keydown", close_on_escape);
    return () => {
      document.removeEventListener("mousedown", close_on_outside);
      document.removeEventListener("keydown", close_on_escape);
    };
  }, [open]);

  function is_active(href: string): boolean {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function get_link_class(href: string): string {
    return `${linkBase} ${is_active(href) ? "bg-white/15 text-white" : "text-white/85 hover:bg-white/10 hover:text-white"}`;
  }

  return (
    <div ref={containerRef} className="ml-auto shrink-0">
      <button
        type="button"
        onClick={() => set_open((current) => !current)}
        aria-expanded={open}
        aria-controls="menu-principal"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/40 px-3 text-sm font-bold text-white hover:bg-white/10 focus-visible:outline-white md:min-h-10"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        {t("menu")}
      </button>

      {/*
        El panel siempre está montado (solo se oculta) para que la campana de notificaciones mantenga al día la
        suscripción de este dispositivo aunque el menú esté cerrado.
      */}
      <nav
        id="menu-principal"
        aria-label={t("label")}
        hidden={!open}
        className="absolute inset-x-0 top-full border-t border-white/20 bg-brand-navy-alt px-4 py-3 shadow-lg md:left-auto md:right-4 md:w-80 md:rounded-b-xl md:border-x md:border-b"
      >
        <div className="mb-3 border-b border-white/15 pb-3">
          <IdentityBadge identity={identity} />
        </div>
        <div className="flex items-center justify-between gap-3">{tools}</div>
        {showItems && (
          <ul className="mt-3 space-y-1 border-t border-white/15 pt-3">
            {items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => set_open(false)}
                  aria-current={is_active(item.href) ? "page" : undefined}
                  className={get_link_class(item.href)}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </nav>
    </div>
  );
}
