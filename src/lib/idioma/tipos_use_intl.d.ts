import type { Locale } from "@/config/idiomas";
import type { Messages } from "@/config/mensajes/es";

/** Tipado de use-intl: las claves de `t("...")` se validan contra `mensajes/es.ts` al compilar. */
declare module "use-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: Messages;
  }
}
