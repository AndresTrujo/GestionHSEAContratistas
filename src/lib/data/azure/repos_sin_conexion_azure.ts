import type { OfflineDevice, OfflineEventRecord } from "@/domain/sin_conexion";
import type {
  OfflineDeviceRepository,
  OfflineEventRepository,
  OfflinePackageRepository,
} from "../repositorios";
import { get_db } from "./conexion";

interface DeviceRow {
  id: string;
  no_empleado: number;
  plataforma: string;
  preparado_en: Date;
  ultima_actualizacion_en: Date;
  revocado_en: Date | null;
  revocado_por: string | null;
}

function map_device(row: DeviceRow): OfflineDevice {
  return {
    id: row.id,
    employeeNumber: String(row.no_empleado),
    platform: row.plataforma,
    preparedAt: row.preparado_en.toISOString(),
    lastRefreshedAt: row.ultima_actualizacion_en.toISOString(),
    revokedAt: row.revocado_en ? row.revocado_en.toISOString() : null,
    revokedBy: row.revocado_por,
  };
}

/** Dispositivos preparados (`dispositivos_sin_conexion`). Se revocan; no vencen. */
export function create_offline_device_repository_azure(): OfflineDeviceRepository {
  return {
    async get(deviceId) {
      const { rows } = await get_db().query<DeviceRow>(`SELECT * FROM dispositivos_sin_conexion WHERE id = $1`, [deviceId]);
      return rows[0] ? map_device(rows[0]) : null;
    },
    async list_by_employee(employeeNumber) {
      const { rows } = await get_db().query<DeviceRow>(
        `SELECT * FROM dispositivos_sin_conexion WHERE no_empleado = $1 ORDER BY preparado_en`,
        [Number(employeeNumber)],
      );
      return rows.map(map_device);
    },
    async list_all() {
      const { rows } = await get_db().query<DeviceRow>(`SELECT * FROM dispositivos_sin_conexion ORDER BY preparado_en DESC`);
      return rows.map(map_device);
    },
    async register(input) {
      const { rows } = await get_db().query<DeviceRow>(
        `MERGE dbo.dispositivos_sin_conexion AS target
           USING (SELECT $1 AS id) AS source ON target.id = source.id
           WHEN MATCHED AND target.no_empleado = $2 THEN
             UPDATE SET plataforma = $3, ultima_actualizacion_en = SYSDATETIMEOFFSET()
           WHEN NOT MATCHED THEN
             INSERT (id, no_empleado, plataforma) VALUES ($1, $2, $3);
         SELECT * FROM dispositivos_sin_conexion WHERE id = $1;`,
        [input.deviceId, Number(input.employeeNumber), input.platform],
      );
      const device = rows[0] ? map_device(rows[0]) : null;
      if (!device || device.employeeNumber !== input.employeeNumber) {
        throw new Error("El dispositivo ya está registrado a nombre de otro empleado");
      }
      return device;
    },
    async touch(deviceId) {
      await get_db().query(
        `UPDATE dispositivos_sin_conexion SET ultima_actualizacion_en = SYSDATETIMEOFFSET() WHERE id = $1`,
        [deviceId],
      );
    },
    async revoke(deviceId, revokedBy) {
      const { rows } = await get_db().query<DeviceRow>(
        `UPDATE dispositivos_sin_conexion
            SET revocado_en = COALESCE(revocado_en, SYSDATETIMEOFFSET()),
                revocado_por = COALESCE(revocado_por, $2)
          WHERE id = $1;
         SELECT * FROM dispositivos_sin_conexion WHERE id = $1;`,
        [deviceId, revokedBy],
      );
      return rows[0] ? map_device(rows[0]) : null;
    },
  };
}

interface PackageRow {
  dispositivo_id: string;
  no_empleado: number;
  emitido_en: Date;
  version_datos: string;
}

/** Entregas del paquete de referencia (`paquetes_sin_conexion`, append-only). */
export function create_offline_package_repository_azure(): OfflinePackageRepository {
  return {
    async append(record) {
      await get_db().query(
        `INSERT INTO paquetes_sin_conexion (dispositivo_id, no_empleado, emitido_en, version_datos)
         VALUES ($1, $2, CAST($3 AS datetimeoffset(3)), $4)`,
        [record.deviceId, Number(record.employeeNumber), record.issuedAt, record.dataVersion],
      );
    },
    async list_by_device(deviceId) {
      const { rows } = await get_db().query<PackageRow>(
        `SELECT dispositivo_id, no_empleado, emitido_en, version_datos
           FROM paquetes_sin_conexion WHERE dispositivo_id = $1 ORDER BY id`,
        [deviceId],
      );
      return rows.map((row) => ({
        deviceId: row.dispositivo_id,
        employeeNumber: String(row.no_empleado),
        issuedAt: row.emitido_en.toISOString(),
        dataVersion: row.version_datos,
      }));
    },
  };
}

interface EventRow {
  id_evento_cliente: string;
  permiso_id: string | null;
  id_cliente_permiso: string;
  tipo: string;
  clave: string | null;
  dispositivo_id: string | null;
  capturado_en: Date;
  aplicado_en: Date;
  resultado: "aplicado" | "rechazado";
  codigo_error: string | null;
}

function map_event(row: EventRow): OfflineEventRecord {
  return {
    clientEventId: row.id_evento_cliente.toLowerCase(),
    permitId: row.permiso_id,
    permitClientId: row.id_cliente_permiso.toLowerCase(),
    type: row.tipo,
    key: row.clave,
    deviceId: row.dispositivo_id,
    capturedAt: row.capturado_en.toISOString(),
    appliedAt: row.aplicado_en.toISOString(),
    result: row.resultado,
    errorCode: row.codigo_error,
  };
}

/** Eventos recibidos de los dispositivos (`eventos_sin_conexion`, append-only). */
export function create_offline_event_repository_azure(): OfflineEventRepository {
  return {
    async find_by_client_event_id(clientEventId) {
      const { rows } = await get_db().query<EventRow>(
        `SELECT * FROM eventos_sin_conexion WHERE id_evento_cliente = CAST($1 AS uniqueidentifier)`,
        [clientEventId],
      );
      return rows[0] ? map_event(rows[0]) : null;
    },
    async append(record) {
      const { rows } = await get_db().query<EventRow>(
        `INSERT INTO eventos_sin_conexion
           (id_evento_cliente, permiso_id, id_cliente_permiso, tipo, clave, dispositivo_id,
            capturado_en, aplicado_en, resultado, codigo_error)
         VALUES (CAST($1 AS uniqueidentifier), $2, CAST($3 AS uniqueidentifier), $4, $5, $6,
                 CAST($7 AS datetimeoffset(3)), CAST($8 AS datetimeoffset(3)), $9, $10);
         SELECT * FROM eventos_sin_conexion WHERE id_evento_cliente = CAST($1 AS uniqueidentifier);`,
        [
          record.clientEventId,
          record.permitId,
          record.permitClientId,
          record.type,
          record.key,
          record.deviceId,
          record.capturedAt,
          record.appliedAt,
          record.result,
          record.errorCode,
        ],
      );
      const row = rows[0];
      if (!row) throw new Error("No se pudo registrar el evento sin conexión");
      return map_event(row);
    },
    async list_by_permit_client_id(permitClientId) {
      const { rows } = await get_db().query<EventRow>(
        `SELECT * FROM eventos_sin_conexion WHERE id_cliente_permiso = CAST($1 AS uniqueidentifier) ORDER BY id`,
        [permitClientId],
      );
      return rows.map(map_event);
    },
  };
}
