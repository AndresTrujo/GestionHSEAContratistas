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
        <Link href="/inicio" className="mr-2 font-display text-lg uppercase leading-tight focus-visible:outline-white sm:text-xl">
          {t.rich(isProviderAdministrator ? "common.brandContractors" : "common.brand", {
            accent: (chunks) => <span className="text-brand-cyan">{chunks}</span>,
          })}
        </Link>

        <MainNav items={navItems} identity={identity} />

        <div className="ml-auto flex items-center gap-3">
          <LanguageToggle />
          {vapidPublicKey && <PushNotificationsButton vapidPublicKey={vapidPublicKey} />}
          <form action={logout_action} className="flex items-center gap-3 text-sm">
            {/* Avatar solo en pantallas pequeñas; nombre y detalle desde lg. */}
            <div className="hidden lg:block">
              <IdentityBadge identity={identity} />
            </div>
            <div className="lg:hidden">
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
