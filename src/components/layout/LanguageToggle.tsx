import { localeNames, supportedLocales } from "@/config/idiomas";
import { set_locale_action } from "@/lib/idioma/acciones";
import { get_locale, get_translator } from "@/lib/idioma/idioma";

/**
 * Botón ES/EN para fondos oscuros (encabezado y login). Cada opción es un botón de envío del mismo formulario:
 * el idioma activo queda marcado con aria-pressed y cada botón se anuncia en su propio idioma.
 */
export async function LanguageToggle() {
  const [locale, t] = await Promise.all([get_locale(), get_translator()]);
  return (
    <form action={set_locale_action} role="group" aria-label={t("language.label")} className="flex rounded-lg border border-white/40 p-0.5">
      {supportedLocales.map((code) => {
        const isActive = code === locale;
        return (
          <button
            key={code}
            type="submit"
            name="locale"
            value={code}
            lang={code}
            aria-pressed={isActive}
            title={t("language.switchTo", { language: localeNames[code] })}
            className={`inline-flex min-h-10 min-w-10 items-center justify-center rounded-md px-2 text-xs font-bold transition focus-visible:outline-white md:min-h-9 ${
              isActive ? "bg-white text-brand-navy" : "text-white/85 hover:bg-white/10 hover:text-white"
            }`}
          >
            <span aria-hidden="true">{code.toUpperCase()}</span>
            <span className="sr-only">{localeNames[code]}</span>
          </button>
        );
      })}
    </form>
  );
}
