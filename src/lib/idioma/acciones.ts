"use server";

import { cookies } from "next/headers";
import { is_locale, localeCookieMaxAgeSeconds, localeCookieName } from "@/config/idiomas";

/**
 * Guarda el idioma elegido con el botón ES/EN. Al cambiar la cookie en una server action, Next vuelve a
 * renderizar la página actual ya en el idioma nuevo (funciona también sin JavaScript).
 */
export async function set_locale_action(formData: FormData): Promise<void> {
  const locale = formData.get("locale");
  if (!is_locale(locale)) return;
  (await cookies()).set(localeCookieName, locale, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: localeCookieMaxAgeSeconds,
  });
}
