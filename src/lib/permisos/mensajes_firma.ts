import { es } from "@/config/mensajes/es";

/**
 * Mensajes de los errores de firma (`?error=firma_<motivo>`), comunes a todos los formatos. El texto vive en
 * `mensajes` (`signErrors`); este mapa en español queda para las páginas que aún no usan el traductor.
 */
export const signErrorMessages: Record<string, string> = es.signErrors;
