import type { WorkTypeCode } from "@/config/documentos_contratista";
import type { PermissionCode } from "@/config/permisos";
import type { RequirementStatus, Semaphore } from "@/domain/contratistas";
import type { CaptureEntry } from "./entradas";

/**
 * Contrato del trabajo sin conexión (versionado con `/v1/`). Estos tipos los comparten el servidor y el
 * navegador: no deben importar nada que solo exista en el servidor.
 */
export const offlineSchemaVersion = 1;

/** Ruta base de los endpoints del modo sin conexión. */
export const offlineApiBase = "/api/sin-conexion/v1";

/** Documento de un colaborador de contratista que importa para validar certificaciones sin conexión (D10). */
export interface OfflineCertification {
  documentTypeCode: string;
  status: RequirementStatus;
  /** Vencimiento (YYYY-MM-DD) de la versión aprobada; null si no vence o no hay. */
  validUntil: string | null;
}

export interface OfflineProviderStaff {
  id: number;
  name: string;
  semaphore: Semaphore | null;
  workTypes: WorkTypeCode[];
  certifications: OfflineCertification[];
  /** Último día en verde de quien hoy no lo está por documentos vencidos (JSA con fecha pasada). */
  greenUntil?: string | null;
}

export interface OfflineProvider {
  id: number;
  name: string;
  staff: OfflineProviderStaff[];
}

export interface OfflineTfsEmployee {
  employeeNumber: string;
  name: string;
  job: string;
  department: string;
}

export interface OfflineDepartment {
  id: number;
  name: string;
}

export interface OfflineSubdepartment {
  id: number;
  departmentId: number;
  name: string;
}

/** Paquete de datos de referencia que se descarga con conexión y se usa sin ella. No lleva `expiresAt` (D2). */
export interface OfflinePackage {
  schemaVersion: typeof offlineSchemaVersion;
  generatedAt: string;
  /** Huella de los datos: cambia cuando cambian las listas. */
  dataVersion: string;
  deviceId: string;
  /** Token firmado por el servidor: lo acompaña cada captura al sincronizar. */
  offlineGrant: string;
  actor: {
    employeeNumber: string;
    name: string;
    jobTitle: string;
    roleCodes: string[];
    permissions: PermissionCode[];
  };
  areas: {
    departments: OfflineDepartment[];
    subdepartments: OfflineSubdepartment[];
    /** Área "Servicio en campo": se preselecciona en los formularios sin conexión. */
    defaultDepartmentId: number | null;
  };
  requesterUnit: { value: string; options: string[] };
  tfsEmployees: OfflineTfsEmployee[];
  providers: OfflineProvider[];
}

/**
 * Evento de una captura. Se aplican en orden en el servidor; cada uno lleva su UUID (idempotencia) y la hora
 * del dispositivo. Hoy solo existe la firma (5b); 5c agrega verificaciones, lecturas y cierre.
 */
export interface CaptureSignEvent {
  eventId: string;
  type: "sign";
  /** Paso de firma: rol (executor…) o `participant_<n>`. */
  key: string;
  /** Trazo como data URL PNG. */
  image: string;
  capturedAt: string;
  /** sha256 del contenido (entries) vigente al firmar: si cambia, la firma no se aplica. */
  contentHash: string;
  /** Solo en la revalidación (`key: "extension"`) de trabajos en alturas. */
  extension?: { hours: number; from: string; to: string };
}

/** Lectura de atmósfera de un espacio confinado (valores por gas: o2, co, h2s, lel). */
export interface CaptureReadingEvent {
  eventId: string;
  type: "reading";
  values: Record<string, number>;
  capturedAt: string;
}

/** Entrada o salida de un ejecutante (posición 1..n) de un espacio confinado. */
export interface CaptureMovementEvent {
  eventId: string;
  type: "movement";
  position: number;
  kind: "entry" | "exit";
  capturedAt: string;
}

/** Cierre del permiso de trabajos en alturas. */
export interface CaptureCloseEvent {
  eventId: string;
  type: "close";
  capturedAt: string;
}

/** Inspección posterior de trabajos calientes (si es "yes" cierra el permiso). */
export interface CapturePostInspectionEvent {
  eventId: string;
  type: "post_inspection";
  result: "yes" | "no";
  capturedAt: string;
}

export type CaptureEvent = CaptureSignEvent | CaptureReadingEvent | CaptureMovementEvent | CaptureCloseEvent | CapturePostInspectionEvent;

/** Cuerpo de `POST /api/sin-conexion/v1/capturas`. */
export interface CapturePayload {
  schemaVersion: number;
  clientId: string;
  permitTypeSlug: string;
  deviceId: string;
  capturedAt: string;
  provisionalFolio: string;
  dataVersion: string;
  entries: CaptureEntry[];
  events: CaptureEvent[];
  offlineGrant: string;
}

export interface CaptureEventOutcome {
  eventId: string;
  result: "aplicado" | "rechazado" | "duplicado";
  errorCode: string | null;
}

/** Respuesta del endpoint de capturas; HTTP 200 salvo sesión vencida (401) o error del servidor (5xx). */
export type CaptureResponse =
  | { status: "synced" | "synced_with_issues"; permitId: string; folio: string; syncedAt: string; events: CaptureEventOutcome[] }
  | { status: "rejected"; errorCode: string }
  | { status: "error"; errorCode: string };

/** Respuesta del endpoint del paquete. */
export interface OfflinePackageResponse {
  package: OfflinePackage;
}
