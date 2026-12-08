import { after } from "next/server";
import { parse_capture_payload, process_capture } from "@/lib/sin_conexion/capturas";
import { is_same_origin, offline_error, require_offline_session } from "@/lib/sin_conexion/sesion_api";

export const dynamic = "force-dynamic";

/** Tope del cuerpo: un JSA con firmas en imagen pesa decenas de KB; 2 MB sobra. */
const maxBodyBytes = 2 * 1024 * 1024;

/**
 * Recibe una captura hecha sin conexión. Es idempotente por `clientId` (el cliente puede reintentar sin
 * duplicar). Sin sesión responde 401; el resto de los resultados van con HTTP 200 y `status` en el cuerpo.
 */
// El nombre POST lo exige Next.js para los route handlers (excepción a la convención snake_case).
// eslint-disable-next-line @typescript-eslint/naming-convention
export async function POST(request: Request): Promise<Response> {
  if (!is_same_origin(request)) return offline_error(403, "origin_invalid");
  const session = await require_offline_session();
  if (session instanceof Response) return session;

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > maxBodyBytes) return offline_error(413, "payload_too_large");
  const text = await request.text();
  if (text.length > maxBodyBytes) return offline_error(413, "payload_too_large");

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return offline_error(400, "invalid_payload");
  }
  const parsed = parse_capture_payload(body);
  if (!parsed.ok) return Response.json({ status: "rejected", errorCode: parsed.errorCode }, { headers: { "Cache-Control": "no-store" } });

  try {
    const result = await process_capture(session, parsed.payload);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    after(() => console.error("[sin-conexion] error al procesar la captura", error));
    return offline_error(500, "server_error");
  }
}
