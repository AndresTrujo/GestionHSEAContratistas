/** Idiomas de la interfaz. El español es el idioma base: los textos nuevos se escriben primero en `mensajes/es.ts`. */
export const supportedLocales = ["es", "en"] as const;

export type Locale = (typeof supportedLocales)[number];

export const defaultLocale: Locale = "es";

/** Cookie con el idioma elegido con el botón ES/EN (no es dato personal: solo guarda "es" o "en"). */
export const localeCookieName = "hsea_idioma";

export const localeCookieMaxAgeSeconds = 60 * 60 * 24 * 365;

/** Nombre de cada idioma en su propio idioma (así lo reconoce quien no entiende el otro). */
export const localeNames: Record<Locale, string> = {
  es: "Español",
  en: "English",
};

/** Zona horaria de la planta: fechas y horas se muestran siempre en hora de CDMX, en cualquier idioma. */
export const appTimeZone = "America/Mexico_City";

/** Texto de una tabla de mensajes por código (p. ej. el `?error=` de la URL); undefined si el código no existe. */
export function pick_message(table: Record<string, string>, code: string | undefined): string | undefined {
  return code !== undefined && Object.hasOwn(table, code) ? table[code] : undefined;
}

export function is_locale(value: unknown): value is Locale {
  return typeof value === "string" && (supportedLocales as readonly string[]).includes(value);
}
