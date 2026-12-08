import { read_jsa_template } from "@/lib/permisos/jsa_pdf_servidor";
import { require_offline_session } from "@/lib/sin_conexion/sesion_api";

export const dynamic = "force-dynamic";

/**
 * Plantilla controlada FO-0066 para generar el PDF del JSA en el dispositivo sin conexión. Solo la recibe quien
 * tiene sesión y permiso de trabajo sin conexión; se guarda al preparar el dispositivo.
 */
// El nombre GET lo exige Next.js para los route handlers (excepción a la convención snake_case).
// eslint-disable-next-line @typescript-eslint/naming-convention
export async function GET(): Promise<Response> {
  const session = await require_offline_session();
  if (session instanceof Response) return session;
  const bytes = await read_jsa_template();
  return new Response(Buffer.from(bytes), { headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store" } });
}
