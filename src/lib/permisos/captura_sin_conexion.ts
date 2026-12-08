import type { OfflineCaptureInfo } from "@/domain/sin_conexion";

/** Datos de una captura hecha sin conexión que se está sincronizando (común a todos los permisos). */
export interface OfflineCreateOptions {
  clientId: string;
  deviceId: string;
  capturedAt: string;
  provisionalFolio: string | null;
  dataVersion: string | null;
  /** La hora del dispositivo difiere de la del servidor más de lo razonable. */
  clockSkew: boolean;
}

/** `WorkPermit.offline`: la hora oficial de sincronización es la del servidor. */
export function to_offline_info(offline: OfflineCreateOptions, syncedAt: string): OfflineCaptureInfo {
  return {
    clientId: offline.clientId,
    deviceId: offline.deviceId,
    capturedAt: offline.capturedAt,
    syncedAt,
    provisionalFolio: offline.provisionalFolio,
    dataVersion: offline.dataVersion,
  };
}

/** Detalles de auditoría de una creación sincronizada desde un dispositivo. */
export function offline_audit_details(offline: OfflineCreateOptions, syncedAt: string): Record<string, string | number | boolean | null> {
  return {
    origin: "offline",
    capturedAt: offline.capturedAt,
    syncedAt,
    deviceId: offline.deviceId,
    clientId: offline.clientId,
    provisionalFolio: offline.provisionalFolio,
    dataVersion: offline.dataVersion,
    clockSkew: offline.clockSkew,
  };
}
