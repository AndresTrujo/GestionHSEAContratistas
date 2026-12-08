import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/layout/AppHeader";
import { appModules, is_module_visible } from "@/config/modulos";
import { PrivacyNoticeModal } from "@/components/layout/PrivacyNoticeModal";
import { privacyNoticeSections, privacyNoticeTitle, privacyNoticeVersion } from "@/config/aviso_privacidad";
import { get_session } from "@/lib/auth/sesion";
import { get_translator } from "@/lib/idioma/idioma";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { accept_privacy_notice_action } from "@/lib/privacidad/acciones";
import { get_session_actor_id } from "@/lib/privacidad/actor_aviso";
import { OfflineSync } from "@/components/sin_conexion/OfflineSync";
import { get_vapid_config } from "@/lib/notificaciones/envio";

export default async function AuthenticatedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await get_session();
  if (!session) redirect("/login");
  // Con contraseña temporal no se usa el sistema hasta cambiarla.
  if (session.kind === "USUARIO_PROVEEDOR" && session.mustChangePassword) {
    redirect("/cambiar-password");
  }

  // Aviso de privacidad (LFPDPPP): sin aceptar la versión vigente, un modal obligatorio cubre la pantalla.
  const hasAcceptedNotice = await get_repositories().privacyConsents.has_accepted(
    get_session_actor_id(session),
    privacyNoticeVersion,
  );

  const t = await get_translator();
  const identity =
    session.kind === "EMPLEADO"
      ? { name: session.name, detail: t("common.employeeDetail", { employeeNumber: session.employeeNumber }) }
      : { name: session.name, detail: session.providerName };

  // Solo las secciones a las que esta persona tiene acceso.
  const navItems = [
    { href: "/inicio", label: t("nav.home") },
    ...appModules
      .filter((appModule) => is_module_visible(appModule, session))
      .map((appModule) => ({ href: appModule.href, label: t(`modules.${appModule.slug}.title`) })),
  ];

  return (
    <div className="min-h-screen bg-neutral-light/15">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-bold focus:text-brand-navy"
      >
        {t("common.skipToContent")}
      </a>
      <AppHeader
        identity={identity}
        navItems={navItems}
        vapidPublicKey={get_vapid_config()?.publicKey ?? null}
        isProviderAdministrator={session.kind === "USUARIO_PROVEEDOR" && session.isAdministrator}
      />
      <main id="contenido" className="mx-auto max-w-6xl px-4 py-8">
        {children}
      </main>
      {session.kind === "EMPLEADO" && session.permissions.includes("sin_conexion:usar") && (
        <OfflineSync sessionEmployee={session.employeeNumber} />
      )}
      {!hasAcceptedNotice && (
        <PrivacyNoticeModal
          title={privacyNoticeTitle}
          version={privacyNoticeVersion}
          sections={privacyNoticeSections}
          action={accept_privacy_notice_action}
        />
      )}
    </div>
  );
}
