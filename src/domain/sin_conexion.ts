/**
 * Trabajo sin conexión (Fase 5). Un dispositivo preparado por un empleado con el permiso
 * `sin_conexion:usar` recibe un paquete de datos de referencia y captura permisos que se suben después.
 */

/** Origen de un permiso o de una firma. */
export type CaptureOrigin = "online" | "offline";

/** Datos de captura de un permiso hecho sin conexión; vive en `WorkPermit.offline`. */
export interface OfflineCaptureInfo {
  /** UUID generado en el dispositivo: da idempotencia a la subida. */
  clientId: string;
  deviceId: string;
  /** Hora del dispositivo al capturar (ISO 8601). */
  capturedAt: string;
  /** Hora del servidor al subir (oficial). */
  syncedAt: string | null;
  /** Folio asignado en el dispositivo mientras no hay folio definitivo. */
  provisionalFolio: string | null;
  /** Versión del paquete de referencia con el que se capturó. */
  dataVersion: string | null;
}

/** Dispositivo preparado. Se revoca (pérdida o robo); no vence. */
export interface OfflineDevice {
  id: string;
  employeeNumber: string;
  platform: string;
  preparedAt: string;
  lastRefreshedAt: string;
  revokedAt: string | null;
  revokedBy: string | null;
}

/** Entrega del paquete de referencia a un dispositivo (bitácora append-only). */
export interface OfflinePackageRecord {
  deviceId: string;
  employeeNumber: string;
  issuedAt: string;
  dataVersion: string;
}

export type OfflineEventResult = "aplicado" | "rechazado";

/** Evento recibido de un dispositivo (bitácora append-only; idempotencia por `clientEventId`). */
export interface OfflineEventRecord {
  clientEventId: string;
  permitId: string | null;
  permitClientId: string;
  type: string;
  key: string | null;
  deviceId: string | null;
  capturedAt: string;
  appliedAt: string;
  result: OfflineEventResult;
  errorCode: string | null;
}
