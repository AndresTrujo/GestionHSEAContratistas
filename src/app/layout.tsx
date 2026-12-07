import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { LanguageProvider } from "@/components/layout/LanguageProvider";
import { get_locale, get_messages, get_translator } from "@/lib/idioma/idioma";
import "./globals.css";

/** Título y descripción en el idioma elegido (Next exige este nombre). */
// eslint-disable-next-line @typescript-eslint/naming-convention
export async function generateMetadata(): Promise<Metadata> {
  const t = await get_translator();
  return {
    title: t("common.appTitle"),
    description: t("common.appDescription"),
    // Instalable en iPhone (pantalla de inicio): requisito de iOS para recibir notificaciones push.
    appleWebApp: { capable: true, title: t("common.appName"), statusBarStyle: "default" },
  };
}

export const viewport: Viewport = {
  themeColor: "#19243E",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await get_locale();
  return (
    <html lang={locale}>
      <body className="min-h-screen antialiased">
        <LanguageProvider locale={locale} messages={get_messages(locale)}>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
