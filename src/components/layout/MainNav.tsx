"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { IdentityBadge, type Identity } from "./IdentityBadge";

export interface NavItem {
  href: string;
  label: string;
}

interface MainNavProps {
  items: NavItem[];
  /** Quién inició sesión; se muestra dentro del menú en pantallas pequeñas. */
  identity: Identity;
  /** Idioma y notificaciones: en celulares van dentro del menú para no encimarse con el nombre de la plataforma. */
  mobileTools: ReactNode;
}

/** Cada opción centra su texto dentro de su propio recuadro. */
const linkBase =
  "flex min-h-11 items-center justify-center rounded-lg px-4 text-center text-sm font-bold transition focus-visible:outline-white md:min-h-10";

/**
 * Navegación principal: barra horizontal en pantallas medianas y grandes, y menú desplegable en celulares.
 * Marca la sección actual (aria-current) y se cierra al elegir una opción. En la pantalla de inicio no se muestran
 * las secciones (ahí las tarjetas ya son la navegación), pero en celulares el menú sigue disponible por el idioma
 * y las notificaciones.
 */
export function MainNav({ items, identity, mobileTools }: MainNavProps) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const [open, set_open] = useState(false);

  const showItems = pathname !== "/inicio";

  function is_active(href: string): boolean {
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function get_link_class(href: string): string {
    return `${linkBase} ${is_active(href) ? "bg-white/15 text-white" : "text-white/85 hover:bg-white/10 hover:text-white"}`;
  }

  return (
    <>
      {showItems && (
        <nav aria-label={t("label")} className="hidden items-center gap-1 md:flex">
          {items.map((item) => (
            <Link key={item.href} href={item.href} aria-current={is_active(item.href) ? "page" : undefined} className={`${get_link_class(item.href)} min-w-28`}>
              {item.label}
            </Link>
          ))}
        </nav>
      )}

      <button
        type="button"
        onClick={() => set_open((current) => !current)}
        aria-expanded={open}
        aria-controls="menu-movil"
        className="ml-auto inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-white/40 px-3 text-sm font-bold text-white hover:bg-white/10 focus-visible:outline-white md:hidden"
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        {t("menu")}
      </button>

      {open && (
        <nav id="menu-movil" aria-label={t("label")} className="absolute inset-x-0 top-full border-t border-white/20 bg-brand-navy-alt px-4 py-3 shadow-lg md:hidden">
          <div className="mb-3 border-b border-white/15 pb-3">
            <IdentityBadge identity={identity} />
          </div>
          <div className="flex items-center justify-between gap-3">{mobileTools}</div>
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
      )}
    </>
  );
}
