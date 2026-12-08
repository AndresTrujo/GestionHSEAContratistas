"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { require_employee_session } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";

const devicesPath = "/administracion/dispositivos";

/**
 * Revoca un dispositivo preparado para trabajar sin conexión (pérdida o robo). Exige `roles:administrar`
 * (ADMIN_HSEA) y queda en la auditoría. Lo capturado después de la revocación se rechaza al sincronizar.
 */
export async function revoke_offline_device(formData: FormData): Promise<void> {
  const session = await require_employee_session();
  if (!session.permissions.includes("roles:administrar")) redirect("/inicio");
  const deviceId = String(formData.get("deviceId") ?? "").trim();
  const { offlineDevices, audit } = get_repositories();

  const device = deviceId ? await offlineDevices.revoke(deviceId, session.employeeNumber) : null;
  if (!device) redirect(`${devicesPath}?error=not_found`);
  await audit.append_event({
    entityType: "dispositivos_sin_conexion",
    entityId: device.id,
    action: "actualizar",
    actorType: "EMPLEADO",
    actorId: session.employeeNumber,
    occurredAt: new Date().toISOString(),
    details: { event: "device_revoked", employee: device.employeeNumber },
  });
  revalidatePath(devicesPath);
  redirect(`${devicesPath}?revocado=1`);
}
