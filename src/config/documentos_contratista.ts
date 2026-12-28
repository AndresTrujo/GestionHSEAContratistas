import type { PermissionCode } from "@/config/permisos";
import type { EquipmentCategory } from "@/config/tipos_equipo";

/** Trabajos específicos que exigen DC-3 (espejo de `tipos_trabajo` en esquema.sql). */
export const workTypes = [
  { code: "CALIENTES", label: "Trabajos calientes", permitTypeSlug: "trabajos-calientes" },
  { code: "ALTURAS", label: "Trabajos en alturas", permitTypeSlug: "trabajos-en-alturas" },
  { code: "CONFINADOS", label: "Espacios confinados", permitTypeSlug: "espacios-confinados" },
] as const;

export type WorkTypeCode = (typeof workTypes)[number]["code"];

export function is_work_type_code(value: string): value is WorkTypeCode {
  return workTypes.some((type) => type.code === value);
}

export type DocumentTypeCode =
  | "IMSS_ALTA"
  | "SEGURO_MEDICO"
  | "IMSS_PAGO_PROVEEDOR"
  | "EXAMEN_MEDICO"
  | "INDUCCION"
  | "DC3_CALIENTES"
  | "DC3_ALTURAS"
  | "DC3_CONFINADOS"
  | "CERT_OPERACION_SEGURA"
  | "TARJETA_CIRCULACION"
  | "POLIZA_SEGURO"
  | "VERIF_VEHICULAR"
  // Retirados (ya no se exigen); se conservan para mostrar los documentos que ya se habían subido.
  | "CERT_CALIDAD"
  | "PROG_MANTENIMIENTO"
  | "TENENCIA_VEHICULAR";

export type DocumentSubjectKind = "EMPLEADO_PROVEEDOR" | "EQUIPO" | "PROVEEDOR";

/** Cómo se identificó el colaborador: CURP y NSS (nacional) o pasaporte (extranjero). */
export type WorkerOrigin = "NACIONAL" | "EXTRANJERO";

/** Con qué número fiscal se registró la empresa: RFC (nacional) o EIN de EE. UU. (extranjero). */
export type ProviderOrigin = "NACIONAL" | "EXTRANJERO";

export interface DocumentTypeDefinition {
  code: DocumentTypeCode;
  label: string;
  appliesTo: DocumentSubjectKind;
  category: "IMSS" | "MEDICO" | "CAPACITACION" | "CERTIFICACION";
  /** true: lo exige a todo el personal / equipo. false: solo si se declara el trabajo ligado. */
  mandatory: boolean;
  /** Meses de vigencia desde la emisión; null si no caduca por sí mismo. */
  validityMonths: number | null;
  /** DC-3 de un trabajo específico; se exige solo si el colaborador lo declaró. */
  workTypeCode: WorkTypeCode | null;
  /** Solo para equipos: categoría a la que se exige. Omitido = a todas (p. ej. el seguro). */
  equipmentCategory?: EquipmentCategory;
  /** Solo para colaboradores: origen al que se exige. Omitido = a todos. */
  workerOrigin?: WorkerOrigin;
  /** Solo para documentos de la empresa: origen del proveedor al que se exige. Omitido = a todos. */
  providerOrigin?: ProviderOrigin;
  /** Permiso que debe tener quien revisa (el médico es distinto del de HSEA). */
  reviewPermission: PermissionCode;
}

/** Catálogo de documentos (espejo de `tipos_documento` en esquema.sql). */
export const documentTypes: DocumentTypeDefinition[] = [
  {
    code: "IMSS_ALTA",
    label: "Alta / datos del IMSS",
    appliesTo: "EMPLEADO_PROVEEDOR",
    category: "IMSS",
    mandatory: true,
    validityMonths: null,
    workTypeCode: null,
    workerOrigin: "NACIONAL",
    reviewPermission: "contratistas:revisar_documentos",
  },
  {
    // Personal extranjero (con pasaporte): sustituye al alta del IMSS.
    code: "SEGURO_MEDICO",
    label: "Comprobante de seguro médico (vigente)",
    appliesTo: "EMPLEADO_PROVEEDOR",
    category: "CERTIFICACION",
    mandatory: true,
    validityMonths: 12,
    workTypeCode: null,
    workerOrigin: "EXTRANJERO",
    reviewPermission: "contratistas:revisar_documentos",
  },
  {
    // Lo sube el proveedor (persona moral), no cada colaborador; cuenta para el semáforo de todo su personal.
    // Sin periodicidad definida por ahora. Sustituye al antiguo IMSS_PAGO por colaborador (desactivado en BD).
    // No se exige a los proveedores registrados con EIN.
    code: "IMSS_PAGO_PROVEEDOR",
    label: "Comprobante de pago del IMSS",
    appliesTo: "PROVEEDOR",
    category: "IMSS",
    mandatory: true,
    validityMonths: null,
    workTypeCode: null,
    providerOrigin: "NACIONAL",
    reviewPermission: "contratistas:revisar_documentos",
  },
  {
    code: "EXAMEN_MEDICO",
    label: "Examen y certificado médico (anual)",
    appliesTo: "EMPLEADO_PROVEEDOR",
    category: "MEDICO",
    mandatory: true,
    validityMonths: 12,
    workTypeCode: null,
    reviewPermission: "contratistas:validar_medico",
  },
  {
    code: "INDUCCION",
    label: "Curso de inducción (vigencia 2 años)",
    appliesTo: "EMPLEADO_PROVEEDOR",
    category: "CAPACITACION",
    mandatory: true,
    validityMonths: 24,
    workTypeCode: null,
    reviewPermission: "contratistas:revisar_documentos",
  },
  {
    code: "DC3_CALIENTES",
    label: "DC-3 trabajos calientes",
    appliesTo: "EMPLEADO_PROVEEDOR",
    category: "CERTIFICACION",
    mandatory: false,
    validityMonths: null,
    workTypeCode: "CALIENTES",
    reviewPermission: "contratistas:revisar_documentos",
  },
  {
    code: "DC3_ALTURAS",
    label: "DC-3 trabajos en alturas",
    appliesTo: "EMPLEADO_PROVEEDOR",
    category: "CERTIFICACION",
    mandatory: false,
    validityMonths: null,
    workTypeCode: "ALTURAS",
    reviewPermission: "contratistas:revisar_documentos",
  },
  {
    code: "DC3_CONFINADOS",
    label: "DC-3 espacios confinados",
    appliesTo: "EMPLEADO_PROVEEDOR",
    category: "CERTIFICACION",
    mandatory: false,
    validityMonths: null,
    workTypeCode: "CONFINADOS",
    reviewPermission: "contratistas:revisar_documentos",
  },
  // Equipos motorizados: los documentos obligatorios dependen de la categoría del tipo de equipo
  // (ver `tipos_equipo.ts`). Equipos: certificado de operación segura y seguro. Unidades: tarjeta de
  // circulación, seguro y verificación.
  {
    code: "CERT_OPERACION_SEGURA",
    label: "Certificado de operación segura (vigente)",
    appliesTo: "EQUIPO",
    category: "CERTIFICACION",
    mandatory: true,
    // Sin periodicidad fija: la vigencia sale de la fecha de vencimiento que se capture al subirlo.
    validityMonths: null,
    workTypeCode: null,
    equipmentCategory: "EQUIPO",
    reviewPermission: "contratistas:revisar_documentos",
  },
  {
    code: "TARJETA_CIRCULACION",
    label: "Tarjeta de circulación",
    appliesTo: "EQUIPO",
    category: "CERTIFICACION",
    mandatory: true,
    validityMonths: null,
    workTypeCode: null,
    equipmentCategory: "UNIDAD",
    reviewPermission: "contratistas:revisar_documentos",
  },
  {
    // Para equipos y unidades.
    code: "POLIZA_SEGURO",
    label: "Seguro vigente",
    appliesTo: "EQUIPO",
    category: "CERTIFICACION",
    mandatory: true,
    validityMonths: 12,
    workTypeCode: null,
    reviewPermission: "contratistas:revisar_documentos",
  },
  {
    code: "VERIF_VEHICULAR",
    label: "Verificación vehicular",
    appliesTo: "EQUIPO",
    category: "CERTIFICACION",
    mandatory: true,
    validityMonths: 6,
    workTypeCode: null,
    equipmentCategory: "UNIDAD",
    reviewPermission: "contratistas:revisar_documentos",
  },
  // Retirados (activo = 0 en BD): ya no se exigen, pero conservan su etiqueta para el historial.
  {
    code: "CERT_CALIDAD",
    label: "Certificado de calidad",
    appliesTo: "EQUIPO",
    category: "CERTIFICACION",
    mandatory: false,
    validityMonths: null,
    workTypeCode: null,
    reviewPermission: "contratistas:revisar_documentos",
  },
  {
    code: "PROG_MANTENIMIENTO",
    label: "Programa de mantenimiento",
    appliesTo: "EQUIPO",
    category: "CERTIFICACION",
    mandatory: false,
    validityMonths: null,
    workTypeCode: null,
    reviewPermission: "contratistas:revisar_documentos",
  },
  {
    code: "TENENCIA_VEHICULAR",
    label: "Tenencia vehicular",
    appliesTo: "EQUIPO",
    category: "CERTIFICACION",
    mandatory: false,
    validityMonths: 12,
    workTypeCode: null,
    reviewPermission: "contratistas:revisar_documentos",
  },
];

/** Documentos que se exigen a un equipo según la categoría de su tipo (`null`: tipo desconocido, solo los generales). */
export function list_required_equipment_documents(category: EquipmentCategory | null): DocumentTypeDefinition[] {
  return documentTypes.filter(
    (type) =>
      type.appliesTo === "EQUIPO" &&
      type.mandatory &&
      (type.equipmentCategory === undefined || type.equipmentCategory === category),
  );
}

/** Documentos obligatorios de un colaborador según su origen (sin los DC-3, que dependen de sus trabajos). */
export function list_required_employee_documents(origin: WorkerOrigin): DocumentTypeDefinition[] {
  return documentTypes.filter(
    (type) =>
      type.appliesTo === "EMPLEADO_PROVEEDOR" &&
      type.mandatory &&
      (type.workerOrigin === undefined || type.workerOrigin === origin),
  );
}

/** Documentos obligatorios de la empresa según su origen (cuentan para el semáforo de todo su personal). */
export function list_required_provider_documents(origin: ProviderOrigin): DocumentTypeDefinition[] {
  return documentTypes.filter(
    (type) =>
      type.appliesTo === "PROVEEDOR" &&
      type.mandatory &&
      (type.providerOrigin === undefined || type.providerOrigin === origin),
  );
}

export function find_document_type(code: string): DocumentTypeDefinition | undefined {
  return documentTypes.find((type) => type.code === code);
}

/** Reglas de los archivos subidos (el almacenamiento real se define aparte). */
export const maxDocumentFileBytes = 5 * 1024 * 1024;
export const allowedDocumentMimeTypes = ["application/pdf", "image/jpeg", "image/png"] as const;
