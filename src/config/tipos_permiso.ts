import type { PermitType, SignerRole, WorkPermit } from "@/domain/permisos";
import { get_jsa_participants, get_participant_key, is_jsa_self_approved, jsaSlug } from "./jsa";

/** Catálogo de formatos controlados de HSEA (fuente: archivos FO-xxxx vigentes). */
export const permitTypes: PermitType[] = [
  {
    slug: "trabajos-en-alturas",
    formCode: "FO-0060",
    name: "Permiso para trabajos en alturas",
    description:
      "Trabajos a más de 1.8 m: escaleras, andamios, plataformas, techos y maquinaria.",
    validityHours: null,
    validityNote:
      "Válido solo en la fecha solicitada; después de las 6:00 p.m. se revalida (máx. 4 h).",
    hasChecklist: true,
    signerRoles: ["executor", "operational_manager", "medical_service", "hsea"],
  },
  {
    slug: "trabajos-calientes",
    formCode: "FO-0131",
    name: "Permiso de trabajos calientes",
    description:
      "Soldadura, corte, oxicorte, barrenado, esmerilado y generación de chispas o flama.",
    validityHours: 12,
    validityNote: "Válido por 12 horas.",
    hasChecklist: true,
    // El solicitante queda registrado al crear el permiso; las firmas con PIN son las de autorización.
    signerRoles: ["executor", "tfs_executor", "operational_manager", "hsea"],
  },
  {
    slug: "espacios-confinados",
    formCode: "FO-0234",
    name: "Permiso para entrada a espacios confinados",
    description:
      "Ingreso a espacios confinados Tipo I o II, con monitoreo de atmósfera.",
    validityHours: 8,
    validityNote: "Vigencia de 8 horas (un turno).",
    hasChecklist: true,
    signerRoles: [
      "requester",
      "operational_manager",
      "medical_service",
      "lookout",
      "hsea",
    ],
  },
  {
    slug: "analisis-seguridad-jsa",
    formCode: "FO-0066",
    name: "Análisis de seguridad de los trabajos (JSA)",
    description:
      "Pasos del trabajo, peligros, controles y evaluación de riesgo (P × S).",
    validityHours: null,
    validityNote: "Se llena en sitio antes de la actividad; se actualiza si cambian las condiciones.",
    hasChecklist: true,
    signerRoles: ["executor", "operational_manager", "hsea"],
  },
  {
    slug: "observacion-preventiva-stop",
    formCode: "FO-0059",
    name: "Seguridad en el trabajo por la observación preventiva (STOP)",
    description:
      "Registro de actos inseguros, condiciones inseguras y aspectos ambientales observados.",
    validityHours: null,
    validityNote: "No aplica; es un registro de observación.",
    hasChecklist: false,
    signerRoles: ["observer", "observed", "supervisor"],
  },
  {
    slug: "ingreso-telefono-celular",
    formCode: "FO-0058",
    name: "Autorización de ingreso con teléfono celular a planta TFS",
    description:
      "Oficio que autoriza al personal contratista a ingresar con celular para fines laborales.",
    validityHours: null,
    validityNote: "Vigencia de 6 meses.",
    hasChecklist: false,
    signerRoles: ["requester", "contractor", "hsea"],
  },
];

export function find_permit_type(slug: string): PermitType | undefined {
  return permitTypes.find((permitType) => permitType.slug === slug);
}

/** Secuencia de firmas de autorización por formato, en el mismo orden en que se muestran. */
const approvalSignatureOrder: Partial<Record<string, SignerRole[]>> = {
  "trabajos-calientes": ["executor", "operational_manager", "tfs_executor", "hsea"],
  "trabajos-en-alturas": ["executor", "operational_manager", "medical_service", "hsea"],
  "espacios-confinados": ["requester", "operational_manager", "medical_service", "lookout"],
  "analisis-seguridad-jsa": ["executor", "operational_manager", "hsea"],
};

/**
 * Autoautorización de Field Service (FISE): quien elabora el permiso con ese rol lo autoriza solo con su
 * propia firma. Por formato: el rol que firma el autor y los roles de autorización que NO forman parte del
 * flujo. El vigía y el cierre de HSEA de confinados siguen firmables (los firma el propio autor, D9).
 */
const selfApprovalRules: Partial<Record<string, { firstRole: SignerRole; skippedRoles: SignerRole[] }>> = {
  "trabajos-calientes": { firstRole: "executor", skippedRoles: ["operational_manager", "tfs_executor", "hsea"] },
  "trabajos-en-alturas": { firstRole: "executor", skippedRoles: ["operational_manager", "medical_service", "hsea"] },
  "espacios-confinados": { firstRole: "requester", skippedRoles: ["operational_manager", "medical_service"] },
  "analisis-seguridad-jsa": { firstRole: "executor", skippedRoles: ["operational_manager", "hsea"] },
};

/** Permiso de un formato con autoautorización elaborado por Field Service. Se fija al crearlo (`selfApprovalFise`). */
export function is_self_approved(permit: WorkPermit): boolean {
  return permit.fields.selfApprovalFise === true && selfApprovalRules[permit.permitTypeSlug] !== undefined;
}

/** Rol cuya firma autoriza el permiso cuando lo autoriza Field Service; null si el formato no lo admite. */
export function get_self_approval_role(permitTypeSlug: string): SignerRole | null {
  return selfApprovalRules[permitTypeSlug]?.firstRole ?? null;
}

/** ¿Esta firma de autorización queda fuera del flujo porque el permiso lo autoriza Field Service? */
export function is_approval_skipped(permit: WorkPermit, key: string): boolean {
  return is_self_approved(permit) && (selfApprovalRules[permit.permitTypeSlug]?.skippedRoles.includes(key as SignerRole) ?? false);
}

/** Aprobaciones de la lista de un formato que el permiso requiere: todas, o solo la del autor si es Field Service. */
export function get_required_approvals<T extends { key: string }>(permit: WorkPermit, approvals: readonly T[]): T[] {
  if (!is_self_approved(permit)) return [...approvals];
  const firstRole = get_self_approval_role(permit.permitTypeSlug);
  return approvals.filter((item) => item.key === firstRole);
}

/** ¿Quien actúa es quien elaboró el permiso? (empleado TFS; los usuarios de proveedor no autoautorizan.) */
export function is_permit_author(permit: WorkPermit, actorId: string): boolean {
  return permit.requestedByEmployeeNumber !== "" && permit.requestedByEmployeeNumber === actorId;
}

/** Indica si una firma de autorización es la siguiente que corresponde registrar. */
export function is_next_approval_signature(permit: WorkPermit, key: string): boolean {
  if (permit.permitTypeSlug === "trabajos-calientes" && key === "tfs_executor" && permit.fields.requiresTfsWorkSignature === false) {
    return false;
  }
  // JSA de Field Service: solo firma el responsable del trabajo; el área y HSE no forman parte del flujo.
  if (is_self_approved(permit) && selfApprovalRules[permit.permitTypeSlug]?.skippedRoles.includes(key as SignerRole)) {
    return false;
  }
  const order = approvalSignatureOrder[permit.permitTypeSlug];
  if (!order) return true;

  const effectiveOrder = (permit.permitTypeSlug === "trabajos-calientes" && permit.fields.requiresTfsWorkSignature === false
    ? order.filter((role) => role !== "tfs_executor")
    : order
  ).filter((role) => !(is_self_approved(permit) && selfApprovalRules[permit.permitTypeSlug]?.skippedRoles.includes(role)));
  const position = effectiveOrder.indexOf(key as SignerRole);
  // Firmas adicionales (verificaciones, participantes y cierre HSEA de confinados)
  // mantienen sus reglas propias y no forman parte de la secuencia de autorización.
  if (position === -1) return true;

  const has_signed = (signatureKey: string) => permit.signatures.some((signature) => signature.key === signatureKey);
  if (!effectiveOrder.slice(0, position).every(has_signed)) return false;

  // AST: el responsable del área y HSE esperan a que todos los participantes hayan firmado. Si lo autoriza
  // Field Service, la firma del responsable del trabajo es la autorización y también espera a los participantes.
  if (permit.permitTypeSlug === jsaSlug && (key !== "executor" || is_jsa_self_approved(permit))) {
    return get_jsa_participants(permit).every((participant) => has_signed(get_participant_key(participant.position)));
  }
  return true;
}
