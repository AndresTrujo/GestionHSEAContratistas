import type {
  PermitSignature,
  PermitStatus,
  WorkPermit,
} from "@/domain/permisos";
import { ValidationError } from "../errores";
import type { WorkPermitRepository } from "../repositorios";
import {
  get_db,
  get_sql_error,
  with_transaction,
  type Queryable,
} from "./conexion";
import { get_shared_active_permits, invalidate_active_permits } from "./permisos_activos";

type PermitFields = Record<string, string | number | boolean | null>;

interface PermitRow {
  id: string;
  tipo_permiso_slug: string;
  anio: number;
  consecutivo: number;
  folio: string;
  estatus: PermitStatus;
  solicitante_no_empleado: number | null;
  solicitante_usuario_proveedor_id: number | null;
  proveedor_id: number | null;
  departamento_id: number | null;
  subdepartamento_id: number | null;
  // Columnas JSON (nvarchar(max)): llegan como texto.
  campos: PermitFields | string;
  firmas_formato: unknown;
  // Captura sin conexión.
  id_cliente?: string | null;
  origen?: string | null;
  capturado_en?: Date | null;
  dispositivo_id?: string | null;
  creado_en: Date;
  creado_por: string;
  actualizado_en: Date;
  actualizado_por: string;
}

/** Violación de FOREIGN KEY (547 con texto "FOREIGN KEY"); el mensaje de SQL Server trae el nombre de la restricción. */
function is_foreign_key_violation(error: unknown): boolean {
  const { number, message } = get_sql_error(error);
  return number === 547 && message.includes("FOREIGN KEY");
}

function get_constraint_name(error: unknown): string {
  return /constraint "([^"]+)"/i.exec(get_sql_error(error).message)?.[1] ?? "desconocida";
}

/** Lee una columna JSON que llega como texto; tolera que ya venga parseada. */
function parse_json_column(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/** Valida lo leído de JSON: cualquier elemento con otra forma se descarta. */
function parse_signatures(value: unknown): PermitSignature[] {
  const parsed = parse_json_column(value);
  if (!Array.isArray(parsed)) return [];
  const result: PermitSignature[] = [];
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) continue;
    const { key, employeeNumber, employeeName, signedAt, image, capturedAt, origin, capturedBy } = item as Record<string, unknown>;
    if (typeof key !== "string" || typeof employeeNumber !== "string" || typeof signedAt !== "string") continue;
    result.push({
      key,
      employeeNumber,
      employeeName: typeof employeeName === "string" ? employeeName : undefined,
      signedAt,
      image: typeof image === "string" ? image : null,
      ...(typeof capturedAt === "string" ? { capturedAt } : {}),
      ...(origin === "offline" ? { origin: "offline" as const } : {}),
      ...(typeof capturedBy === "string" ? { capturedBy } : {}),
    });
  }
  return result;
}

/** Claves reservadas de `campos` con los datos de captura que no tienen columna propia. */
const offlineProvisionalFolioKey = "offlineProvisionalFolio";
const offlineDataVersionKey = "offlineDataVersion";

function map_offline(row: PermitRow, fields: PermitFields): WorkPermit["offline"] {
  if (row.origen !== "offline" || !row.id_cliente || !row.capturado_en) return undefined;
  const provisionalFolio = fields[offlineProvisionalFolioKey];
  const dataVersion = fields[offlineDataVersionKey];
  return {
    clientId: row.id_cliente.toLowerCase(),
    deviceId: row.dispositivo_id ?? "",
    capturedAt: row.capturado_en.toISOString(),
    syncedAt: row.creado_en.toISOString(),
    provisionalFolio: typeof provisionalFolio === "string" ? provisionalFolio : null,
    dataVersion: typeof dataVersion === "string" ? dataVersion : null,
  };
}

function map_permit(row: PermitRow): WorkPermit {
  const fields = (parse_json_column(row.campos) ?? {}) as PermitFields;
  const offline = map_offline(row, fields);
  return {
    id: row.id,
    permitTypeSlug: row.tipo_permiso_slug,
    status: row.estatus,
    requestedByEmployeeNumber: row.solicitante_no_empleado === null ? "" : String(row.solicitante_no_empleado),
    requestedByProviderUserId: row.solicitante_usuario_proveedor_id,
    providerId: row.proveedor_id === null ? null : String(row.proveedor_id),
    area:
      row.departamento_id === null
        ? null
        : { departmentId: row.departamento_id, subdepartmentId: row.subdepartamento_id },
    signatures: parse_signatures(row.firmas_formato),
    fields,
    ...(offline ? { offline } : {}),
    createdAt: row.creado_en.toISOString(),
    createdBy: row.creado_por,
    updatedAt: row.actualizado_en.toISOString(),
    updatedBy: row.actualizado_por,
  };
}

interface RoleSignatureRow {
  permiso_id: string;
  rol_firma: string;
  no_empleado: number | null;
  usuario_proveedor_id: number | null;
  firmado_en: Date;
  imagen_firma: string | null;
  nombre_firmante: string;
  capturada_en: Date | null;
  origen: string;
  capturada_por: string | null;
}

/**
 * Firmas de rol de los permisos (tabla `firmas_permiso`, fuente de verdad: rol, área, segregación). Con
 * `includeImages` en false se omiten los trazos, que pesan mucho, para los listados.
 */
async function load_role_signatures(
  db: Queryable,
  permitIds: string[],
  includeImages: boolean,
): Promise<Map<string, PermitSignature[]>> {
  const result = new Map<string, PermitSignature[]>();
  if (permitIds.length === 0) return result;
  // Los ids viajan como un arreglo JSON (OPENJSON) para no toparse con el límite de 2100 parámetros.
  const { rows } = await db.query<RoleSignatureRow>(
    `SELECT permiso_id, rol_firma, no_empleado, usuario_proveedor_id, firmado_en, nombre_firmante,
            capturada_en, origen, capturada_por,
            ${includeImages ? "imagen_firma" : "CAST(NULL AS nvarchar(max)) AS imagen_firma"}
       FROM firmas_permiso WHERE permiso_id IN (SELECT value FROM OPENJSON($1)) ORDER BY id`,
    [JSON.stringify(permitIds)],
  );
  for (const row of rows) {
    const list = result.get(row.permiso_id) ?? [];
    list.push({
      key: row.rol_firma,
      employeeNumber: row.no_empleado !== null ? String(row.no_empleado) : `P-${row.usuario_proveedor_id}`,
      employeeName: row.nombre_firmante,
      signedAt: row.firmado_en.toISOString(),
      image: row.imagen_firma,
      ...(row.origen === "offline" && row.capturada_en
        ? { capturedAt: row.capturada_en.toISOString(), origin: "offline" as const, capturedBy: row.capturada_por ?? undefined }
        : {}),
    });
    result.set(row.permiso_id, list);
  }
  return result;
}

/** Une las firmas del formato (verificaciones, extensión, participantes…) con las de rol; si chocan, vale la de rol. */
function merge_signatures(formatSignatures: PermitSignature[], roleSignatures: PermitSignature[]): PermitSignature[] {
  const roleKeys = new Set(roleSignatures.map((signature) => signature.key));
  return [...formatSignatures.filter((signature) => !roleKeys.has(signature.key)), ...roleSignatures].sort((first, second) =>
    first.signedAt.localeCompare(second.signedAt),
  );
}

/** Prefijo del folio ("TC" en "TC-2026-0001"); si el formato no trae uno, "PT". */
function get_folio_prefix(permit: WorkPermit): string {
  const match = /^([A-Za-z]+)-\d{4}-\d+$/.exec(String(permit.fields.folio ?? ""));
  return match?.[1]?.toUpperCase() ?? "PT";
}

/** Fecha del permiso como texto AAAA-MM-DD: misma regla que `get_permit_date` (fecha_permiso.ts). */
const permitDateSql = `CASE WHEN JSON_VALUE(p.campos, '$.date') LIKE '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
       THEN JSON_VALUE(p.campos, '$.date')
       ELSE CONVERT(nvarchar(10), CAST(p.creado_en AT TIME ZONE 'Central Standard Time (Mexico)' AS date), 23) END`;

/**
 * Fila de permiso sin los trazos de firma (PNG en base64): los listados no los muestran. De cada firma se leen solo
 * los campos que usa `parse_signatures`; quitar la imagen con JSON_MODIFY obligaba a SQL a reescribirla completa.
 */
const lightPermitColumnsSql = `p.id, p.tipo_permiso_slug, p.anio, p.consecutivo, p.folio, p.estatus,
            p.solicitante_no_empleado, p.solicitante_usuario_proveedor_id, p.proveedor_id,
            p.departamento_id, p.subdepartamento_id, p.campos,
            p.id_cliente, p.origen, p.capturado_en, p.dispositivo_id,
            COALESCE((SELECT f.*
                        FROM OPENJSON(p.firmas_formato)
                             WITH ([key] nvarchar(max), employeeNumber nvarchar(max), employeeName nvarchar(max),
                                   signedAt nvarchar(max), capturedAt nvarchar(max), origin nvarchar(max),
                                   capturedBy nvarchar(max)) AS f
                         FOR JSON PATH),
                     '[]') AS firmas_formato,
            p.creado_en, p.creado_por, p.actualizado_en, p.actualizado_por`;

/** Convierte las filas ligeras en permisos y les une las firmas de rol (sin trazo). */
async function build_light_permits(rows: PermitRow[]): Promise<WorkPermit[]> {
  const roleSignatures = await load_role_signatures(get_db(), rows.map((row) => row.id), false);
  return rows.map((row) => {
    const permit = map_permit(row);
    return { ...permit, signatures: merge_signatures(permit.signatures, roleSignatures.get(row.id) ?? []) };
  });
}

/** Listado sin trazos de firma. */
async function list_permits(condition: string, params: unknown[]): Promise<WorkPermit[]> {
  const { rows } = await get_db().query<PermitRow>(
    `SELECT ${lightPermitColumnsSql} FROM permisos_trabajo p WHERE ${condition} ORDER BY p.anio, p.consecutivo`,
    params,
  );
  return build_light_permits(rows);
}

/**
 * Filas ligeras de los permisos en curso ya leídas (por proceso). Una fila vale mientras no cambien su
 * `actualizado_en` ni su estatus en la BD, así que sirve también con varias instancias.
 */
const activeRows = new Map<string, PermitRow>();

/**
 * Permisos en curso: primero lee solo la versión de cada uno y después trae completos únicamente los nuevos o
 * modificados. Las firmas de rol se leen siempre, porque firmar no cambia la fila del permiso.
 */
async function list_active_permits(condition: string, params: unknown[], isFullList: boolean): Promise<WorkPermit[]> {
  const { rows: versions } = await get_db().query<Pick<PermitRow, "id" | "estatus" | "actualizado_en">>(
    `SELECT p.id, p.estatus, p.actualizado_en FROM permisos_trabajo p WHERE ${condition} ORDER BY p.anio, p.consecutivo`,
    params,
  );
  const staleIds = versions
    .filter((version) => {
      const known = activeRows.get(version.id);
      return known?.estatus !== version.estatus || known.actualizado_en.getTime() !== version.actualizado_en.getTime();
    })
    .map((version) => version.id);
  const rowsById = new Map(versions.flatMap(({ id }) => {
    const known = activeRows.get(id);
    return known ? [[id, known] as const] : [];
  }));
  if (staleIds.length > 0) {
    const { rows } = await get_db().query<PermitRow>(
      `SELECT ${lightPermitColumnsSql} FROM permisos_trabajo p WHERE p.id IN (SELECT value FROM OPENJSON($1))`,
      [JSON.stringify(staleIds)],
    );
    for (const row of rows) {
      activeRows.set(row.id, row);
      rowsById.set(row.id, row);
    }
  }
  if (isFullList) {
    // Los que ya no están en curso (cerrados, rechazados) no se conservan en memoria.
    for (const id of activeRows.keys()) if (!rowsById.has(id)) activeRows.delete(id);
  }
  const permits = await build_light_permits(versions.flatMap(({ id }) => rowsById.get(id) ?? []));
  return permits.filter((permit) => !permit.fields.deletedAt);
}

async function get_permit_by_id(id: string): Promise<WorkPermit | null> {
  const { rows } = await get_db().query<PermitRow>(`SELECT * FROM permisos_trabajo WHERE id = $1`, [id]);
  const row = rows[0];
  if (!row) return null;
  const permit = map_permit(row);
  const roleSignatures = await load_role_signatures(get_db(), [row.id], true);
  return { ...permit, signatures: merge_signatures(permit.signatures, roleSignatures.get(row.id) ?? []) };
}

/**
 * Permisos de trabajo sobre `permisos_trabajo`. Al crear, la BD asigna el consecutivo por tipo y
 * año (siguiente_consecutivo) y el folio se reescribe con ese número, también en `fields.folio`,
 * para que el contador sea único aunque dos personas creen a la vez. Las firmas de rol viven en
 * `firmas_permiso` y se unen al leer; `firmas_formato` guarda solo los pasos que no son un rol
 * (verificaciones, revalidación, participantes, solicitante) y las de permisos anteriores.
 * `permisos_trabajo` tiene triggers: no se usa OUTPUT sin INTO, se relee la fila con SELECT.
 */
export function create_permit_repository_azure(): WorkPermitRepository {
  return {
    async list_by_type(permitTypeSlug, filter) {
      const conditions = [`p.tipo_permiso_slug = $1`, `JSON_VALUE(p.campos, '$.deletedAt') IS NULL`];
      const params: unknown[] = [permitTypeSlug];
      const add = (condition: string, value: unknown): void => {
        params.push(value);
        conditions.push(`${condition} $${params.length}`);
      };
      if (filter?.departmentId !== undefined) add(`p.departamento_id =`, filter.departmentId);
      if (filter?.from) add(`${permitDateSql} >=`, filter.from);
      if (filter?.to) add(`${permitDateSql} <=`, filter.to);
      return list_permits(conditions.join(" AND "), params);
    },
    async count_by_type(permitTypeSlug) {
      const { rows } = await get_db().query<{ total: number | string }>(
        `SELECT COUNT(*) AS total FROM permisos_trabajo WHERE tipo_permiso_slug = $1`,
        [permitTypeSlug],
      );
      return Number(rows[0]?.total ?? 0);
    },
    async list_active(filter) {
      if (filter.permitTypeSlugs.length === 0 || filter.statuses.length === 0) return [];
      const condition = `p.tipo_permiso_slug IN (SELECT value FROM OPENJSON($1))
           AND p.estatus IN (SELECT value FROM OPENJSON($2))`;
      const params = [JSON.stringify(filter.permitTypeSlugs), JSON.stringify(filter.statuses)];
      if (filter.updatedSince !== undefined) {
        return list_active_permits(
          `${condition} AND p.actualizado_en >= CAST($3 AS datetimeoffset(3))`,
          [...params, filter.updatedSince],
          false,
        );
      }
      return get_shared_active_permits(params.join("|"), () => list_active_permits(condition, params, true));
    },
    get_by_id: get_permit_by_id,
    async find_by_client_id(clientId) {
      const { rows } = await get_db().query<{ id: string }>(
        `SELECT id FROM permisos_trabajo WHERE id_cliente = CAST($1 AS uniqueidentifier)`,
        [clientId],
      );
      const id = rows[0]?.id;
      return id ? get_permit_by_id(id) : null;
    },
    async save(permit) {
      const requesterUserId = permit.requestedByProviderUserId ?? null;
      const requester = requesterUserId === null ? Number(permit.requestedByEmployeeNumber) : null;
      if (requesterUserId === null && !Number.isSafeInteger(requester)) {
        throw new ValidationError("El solicitante del permiso debe ser un empleado o un usuario de proveedor");
      }
      const departmentId = permit.area?.departmentId ?? null;
      const subdepartmentId = permit.area?.subdepartmentId ?? null;
      const providerId = permit.providerId === null ? null : Number(permit.providerId);

      try {
        const result = await with_transaction(async (db) => {
          const existing = await db.query(
            `SELECT 1 AS ok FROM permisos_trabajo WITH (UPDLOCK, ROWLOCK) WHERE id = $1`,
            [permit.id],
          );

          if (existing.rowCount > 0) {
            // Las firmas de rol viven solo en `firmas_permiso`: aquí se guardan las demás (verificaciones,
            // revalidación, participantes y las de permisos anteriores a ese modelo).
            const roleSignatures = (await load_role_signatures(db, [permit.id], false)).get(permit.id) ?? [];
            const roleKeys = new Set(roleSignatures.map((signature) => signature.key));
            const formatSignatures = permit.signatures.filter((signature) => !roleKeys.has(signature.key));

            const { rows } = await db.query<PermitRow>(
              `UPDATE permisos_trabajo
                  SET estatus = $2, proveedor_id = $3, departamento_id = $4, subdepartamento_id = $5,
                      campos = $6, firmas_formato = $7,
                      actualizado_en = SYSDATETIMEOFFSET(), actualizado_por = $8
                WHERE id = $1;
               SELECT * FROM permisos_trabajo WHERE id = $1;`,
              [
                permit.id,
                permit.status,
                providerId,
                departmentId,
                subdepartmentId,
                // El folio ya asignado no se modifica.
                JSON.stringify(permit.fields),
                JSON.stringify(formatSignatures),
                permit.updatedBy,
              ],
            );
            const row = rows[0];
            if (!row) throw new Error("No se pudo actualizar el permiso");
            const saved = map_permit(row);
            return { ...saved, signatures: merge_signatures(saved.signatures, roleSignatures) };
          }

          // Procedimiento almacenado: devuelve una fila con anio_folio y consecutivo_folio.
          const counter = await db.query<{ anio_folio: number; consecutivo_folio: number }>(
            `EXEC dbo.siguiente_consecutivo $1`,
            [permit.permitTypeSlug],
          );
          const issued = counter.rows[0];
          if (!issued) throw new Error("No se pudo obtener el consecutivo del folio");
          const folio = `${get_folio_prefix(permit)}-${issued.anio_folio}-${String(issued.consecutivo_folio).padStart(4, "0")}`;

          const { rows } = await db.query<PermitRow>(
            `INSERT INTO permisos_trabajo
               (id, tipo_permiso_slug, anio, consecutivo, folio, estatus,
                solicitante_tipo, solicitante_no_empleado, solicitante_usuario_proveedor_id, proveedor_id,
                departamento_id, subdepartamento_id, campos, firmas_formato,
                creado_en, creado_por, actualizado_en, actualizado_por,
                id_cliente, origen, capturado_en, dispositivo_id)
             VALUES ($1, $2, $3, $4, $5, $6, $17, $7, $18, $8, $9, $10, $11, $12,
                     CAST($13 AS datetimeoffset(3)), $14, CAST($15 AS datetimeoffset(3)), $16,
                     CAST($19 AS uniqueidentifier), $20, CAST($21 AS datetimeoffset(3)), $22);
             SELECT * FROM permisos_trabajo WHERE id = $1;`,
            [
              permit.id,
              permit.permitTypeSlug,
              issued.anio_folio,
              issued.consecutivo_folio,
              folio,
              permit.status,
              requester,
              providerId,
              departmentId,
              subdepartmentId,
              JSON.stringify({
                ...permit.fields,
                folio,
                ...(permit.offline
                  ? {
                      [offlineProvisionalFolioKey]: permit.offline.provisionalFolio,
                      [offlineDataVersionKey]: permit.offline.dataVersion,
                    }
                  : {}),
              }),
              JSON.stringify(permit.signatures),
              permit.createdAt,
              permit.createdBy,
              permit.updatedAt,
              permit.updatedBy,
              requesterUserId === null ? "EMPLEADO" : "USUARIO_PROVEEDOR",
              requesterUserId,
              permit.offline?.clientId ?? null,
              permit.offline ? "offline" : "online",
              permit.offline?.capturedAt ?? null,
              permit.offline?.deviceId ?? null,
            ],
          );
          const row = rows[0];
          if (!row) throw new Error("No se pudo crear el permiso");
          return map_permit(row);
        });
        invalidate_active_permits();
        return result;
      } catch (error) {
        if (is_foreign_key_violation(error)) {
          throw new ValidationError(
            `El solicitante, el proveedor o el área del permiso no existen (restricción: ${get_constraint_name(error)})`,
          );
        }
        throw error;
      }
    },
  };
}
