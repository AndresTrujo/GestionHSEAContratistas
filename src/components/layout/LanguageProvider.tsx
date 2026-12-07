"use client";

import type { ReactNode } from "react";
import { IntlProvider } from "use-intl";
import { appTimeZone, type Locale } from "@/config/idiomas";
import type { Messages } from "@/config/mensajes/es";

/** Da a los componentes de cliente el idioma y sus textos (`useTranslations`). Lo monta el layout raíz. */
export function LanguageProvider({ locale, messages, children }: { locale: Locale; messages: Messages; children: ReactNode }) {
  return (
    <IntlProvider locale={locale} messages={messages} timeZone={appTimeZone}>
      {children}
    </IntlProvider>
  );
}
