import { get_session, type EmployeeSession } from "@/lib/auth/sesion";

/** Respuesta JSON de error de los endpoints del modo sin conexión (nunca se guarda en caché). */
export function offline_error(status: number, errorCode: string): Response {
  return Response.json({ status: "error", errorCode }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Sesión de un empleado con el permiso `sin_conexion:usar` (rol FISE). Sin sesión vigente responde 401 (el
 * cliente lleva a iniciar sesión y vuelve a la bandeja); sin el permiso, 403.
 */
export async function require_offline_session(): Promise<EmployeeSession | Response> {
  const session = await get_session();
  if (!session) return offline_error(401, "session_required");
  if (session.kind !== "EMPLEADO" || !session.permissions.includes("sin_conexion:usar")) {
    return offline_error(403, "not_allowed");
  }
  return session;
}

/** Los orígenes de la petición y de la app deben coincidir (los route handlers no traen la protección CSRF de las server actions). */
export function is_same_origin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // GET del mismo sitio sin cabecera Origin
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return host !== null && new URL(origin).host === host;
  } catch {
    return false;
  }
}
