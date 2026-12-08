import { get_actor_type } from "@/lib/permisos/actor";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { build_offline_package } from "@/lib/sin_conexion/paquete";
import { offline_error, require_offline_session } from "@/lib/sin_conexion/sesion_api";
import type { OfflinePackageResponse } from "@/lib/sin_conexion/tipos";

export const dynamic = "force-dynamic";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Paquete de datos de referencia para trabajar sin conexión. Se descarga al preparar el dispositivo y en cada
 * apertura con conexión; registra (o actualiza) el dispositivo, deja la entrega en `paquetes_sin_conexion` y en
 * la auditoría. Un dispositivo revocado ya no recibe paquete.
 */
// El nombre GET lo exige Next.js para los route handlers (excepción a la convención snake_case).
// eslint-disable-next-line @typescript-eslint/naming-convention
export async function GET(request: Request): Promise<Response> {
  const session = await require_offline_session();
  if (session instanceof Response) return session;

  const url = new URL(request.url);
  const deviceId = (url.searchParams.get("deviceId") ?? "").trim();
  const platform = (url.searchParams.get("platform") ?? "").trim().slice(0, 100) || "desconocida";
  if (!uuidPattern.test(deviceId)) return offline_error(400, "device_invalid");

  const { offlineDevices, offlinePackages, audit } = get_repositories();
  const existing = await offlineDevices.get(deviceId);
  if (existing && existing.employeeNumber !== session.employeeNumber) return offline_error(409, "device_other_employee");
  if (existing?.revokedAt) return offline_error(403, "device_revoked");

  const device = await offlineDevices.register({ deviceId, employeeNumber: session.employeeNumber, platform });
  const offlinePackage = await build_offline_package(session, deviceId);
  await offlinePackages.append({
    deviceId,
    employeeNumber: session.employeeNumber,
    issuedAt: offlinePackage.generatedAt,
    dataVersion: offlinePackage.dataVersion,
  });
  await audit.append_event({
    entityType: "dispositivos_sin_conexion",
    entityId: device.id,
    action: existing ? "actualizar" : "crear",
    actorType: get_actor_type(session.employeeNumber),
    actorId: session.employeeNumber,
    occurredAt: offlinePackage.generatedAt,
    details: {
      event: existing ? "package_refreshed" : "device_prepared",
      platform,
      dataVersion: offlinePackage.dataVersion,
    },
  });

  const body: OfflinePackageResponse = { package: offlinePackage };
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
