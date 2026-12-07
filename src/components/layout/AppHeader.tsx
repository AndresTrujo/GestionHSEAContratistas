import Image from "next/image";
import Link from "next/link";
import { logout_action } from "@/lib/auth/acciones";
import { get_translator } from "@/lib/idioma/idioma";
import { IdentityBadge, type Identity } from "./IdentityBadge";
import { LanguageToggle } from "./LanguageToggle";
import { MainNav, type NavItem } from "./MainNav";
import { PushNotificationsButton } from "./PushNotificationsButton";

interface AppHeaderProps {
  /** Quién inició sesión. */
  identity: Identity;
  /** Secciones a las que tiene acceso esta persona. */
  navItems: NavItem[];
  /** Llave pública VAPID; sin ella no se muestra la campana de notificaciones. */
  vapidPublicKey: string | null;
  /** Administrador de un proveedor: ve el nombre "Gestión HSEA Contratistas"; los demás, el de la plataforma. */
  isProviderAdministrator: boolean;
}

export async function AppHeader({ identity, navItems, vapidPublicKey, isProviderAdministrator }: AppHeaderProps) {
  const t = await get_translator();
  return (
    <header className="sticky top-0 z-30 bg-brand-navy text-white shadow-md">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2">
        <Link href="/inicio" className="mr-2 flex min-w-0 items-center gap-3 font-display text-lg uppercase leading-tight focus-visible:outline-white sm:text-xl">
          {/* El logotipo es azul marino: va sobre una placa blanca para contrastar con el encabezado. */}
          <span className="flex shrink-0 items-center rounded-md bg-white px-2 py-1">
            <Image src="/logos/tfs.png" alt={t("common.tfsLogo")} width={360} height={143} priority className="h-7 w-auto sm:h-8" />
          </span>
          <span className="min-w-0">
            {t.rich(isProviderAdministrator ? "common.brandContractors" : "common.brand", {
              accent: (chunks) => <span className="text-brand-cyan">{chunks}</span>,
            })}
          </span>
        </Link>

        <MainNav
          items={navItems}
          identity={identity}
          mobileTools={
            <>
              <LanguageToggle />
              {vapidPublicKey && <PushNotificationsButton vapidPublicKey={vapidPublicKey} />}
            </>
          }
        />

        <div className="ml-auto flex shrink-0 items-center gap-3">
          {/* En celulares el idioma y las notificaciones van dentro del menú (MainNav). */}
          <div className="hidden items-center gap-3 md:flex">
            <LanguageToggle />
            {vapidPublicKey && <PushNotificationsButton vapidPublicKey={vapidPublicKey} />}
          </div>
          <form action={logout_action} className="flex items-center gap-3 text-sm">
            {/* Nombre y detalle desde lg; avatar en tabletas. En celulares la identidad se ve dentro del menú. */}
            <div className="hidden lg:block">
              <IdentityBadge identity={identity} />
            </div>
            <div className="hidden md:block lg:hidden">
              <IdentityBadge identity={identity} compact />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-11 items-center rounded-lg border border-white/40 px-3 font-bold hover:bg-white/10 focus-visible:outline-white md:min-h-10"
            >
              {t("common.signOut")}
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
