import { cookies, headers } from "next/headers";
import { cache } from "react";
import { createTranslator } from "use-intl";
import { appTimeZone, defaultLocale, is_locale, localeCookieName, type Locale } from "@/config/idiomas";
import { en } from "@/config/mensajes/en";
import { es, type Messages } from "@/config/mensajes/es";

const messagesByLocale: Record<Locale, Messages> = { es, en };

/** Primer idioma que pide el navegador (`Accept-Language`), si es uno de los que hay. */
function read_browser_locale(acceptLanguage: string | null): Locale | null {
  const first = acceptLanguage?.split(",")[0]?.trim().slice(0, 2).toLowerCase();
  return is_locale(first) ? first : null;
}

/**
 * Idioma de la petición: el elegido con el botón ES/EN (cookie); si nunca se eligió, el del navegador;
 * si tampoco es uno de los disponibles, español. Se calcula una vez por petición.
 */
export const get_locale = cache(async (): Promise<Locale> => {
  const chosen = (await cookies()).get(localeCookieName)?.value;
  if (is_locale(chosen)) return chosen;
  return read_browser_locale((await headers()).get("accept-language")) ?? defaultLocale;
});

export function get_messages(locale: Locale): Messages {
  return messagesByLocale[locale];
}

/** Traductor de un idioma dado, sin leer la petición (p. ej. avisos push que se envían en segundo plano). */
export function get_translator_for(locale: Locale) {
  return createTranslator({ locale, messages: get_messages(locale), timeZone: appTimeZone });
}

export type Translator = ReturnType<typeof get_translator_for>;

/** Traductor para componentes de servidor y server actions (los de cliente usan `useTranslations`). */
export async function get_translator(): Promise<Translator> {
  return get_translator_for(await get_locale());
}
