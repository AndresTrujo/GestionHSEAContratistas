import { documentTypes, type WorkTypeCode } from "@/config/documentos_contratista";
import { jsaMaxParticipants, jsaPermitQuestions, jsaPermitWorkTypes } from "@/config/jsa";
import type { RequirementStatus } from "@/domain/contratistas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import type { PermitActor } from "./actor";

/** Un colaborador de contratista al que le falta alguna certificación que exige el trabajo del JSA. */
export interface CertificationIssue {
  name: string;
  missing: string[];
}

const statusText: Record<RequirementStatus, string> = {
  FALTANTE: "no se ha cargado",
  EN_REVISION: "en revisión",
  APROBADO: "aprobado",
  RECHAZADO: "rechazado",
  REVOCADO: "aprobación revocada",
  VENCIDO: "vencido",
};

/**
 * Si el JSA marca que el trabajo requiere permiso (alturas, espacios confinados o caliente), revisa el perfil de
 * cada colaborador de contratista elegido como participante: debe tener declarado ese trabajo y su DC-3 aprobado y
 * vigente. Devuelve a quienes no cumplen (lista vacía = todo en orden). Sin contratista o sin permisos, no hay nada que validar.
 */
export async function find_jsa_certification_issues(
  formData: FormData,
  actor: PermitActor,
  options: { capturedAt?: string; trace?: { relaxed: boolean } } = {},
): Promise<CertificationIssue[]> {
  // Captura sin conexión (D10): un DC-3 vencido hoy pero vigente el día de la captura cuenta como válido.
  // Si el JSA se registra con fecha pasada, cuenta la vigencia del día del trabajo.
  const captureDay = options.capturedAt?.slice(0, 10) ?? null;
  const workDay = String(formData.get("date") ?? "");
  const referenceDay = captureDay && /^\d{4}-\d{2}-\d{2}$/.test(workDay) && workDay < captureDay ? workDay : captureDay;
  const required: WorkTypeCode[] = [];
  for (const question of jsaPermitQuestions) {
    const workType = jsaPermitWorkTypes[question.field];
    if (formData.get(question.field) === "yes" && workType && !required.includes(workType)) required.push(workType);
  }
  if (required.length === 0) return [];

  const rawProvider = actor.providerId ?? String(formData.get("providerId") ?? "").trim();
  const providerId = Number(rawProvider);
  if (!rawProvider || !Number.isSafeInteger(providerId)) return [];

  const { providerEmployees } = get_repositories();
  // Semáforos de todo el personal en una consulta, en lugar de dos por participante.
  const [staff, semaphores] = await Promise.all([
    providerEmployees.list_employees(providerId),
    providerEmployees.list_semaphores(providerId),
  ]);
  const requirementsByStaff = new Map(
    semaphores.flatMap((item) =>
      item.subject.kind === "EMPLEADO_PROVEEDOR" ? [[item.subject.providerEmployeeId, item.requirements] as const] : [],
    ),
  );
  const issues: CertificationIssue[] = [];
  const checked = new Set<number>();

  const rawCount = Number(String(formData.get("participantCount") ?? ""));
  const participantCount = Number.isInteger(rawCount) && rawCount >= jsaMaxParticipants && rawCount <= 100
    ? rawCount
    : jsaMaxParticipants;
  for (let position = 1; position <= participantCount; position += 1) {
    const raw = String(formData.get(`participantStaff${position}`) ?? "").trim();
    const member = raw ? staff.find((candidate) => String(candidate.id) === raw) : undefined;
    if (!member || checked.has(member.id)) continue;
    checked.add(member.id);

    const requirements = requirementsByStaff.get(member.id) ?? [];
    const missing: string[] = [];
    for (const workType of required) {
      const type = documentTypes.find((item) => item.workTypeCode === workType);
      if (!type) continue;
      const requirement = requirements.find((item) => item.documentTypeCode === type.code);
      if (requirement?.status === "APROBADO") continue;
      if (referenceDay && requirement?.status === "VENCIDO" && requirement.validUntil !== null && requirement.validUntil >= referenceDay) {
        if (options.trace) options.trace.relaxed = true;
        continue;
      }
      missing.push(`${type.label}: ${requirement ? statusText[requirement.status] : "el trabajo no está declarado en su perfil"}`);
    }
    if (missing.length > 0) {
      issues.push({
        name: [member.firstName, member.middleName, member.paternalSurname, member.maternalSurname].filter(Boolean).join(" "),
        missing,
      });
    }
  }
  return issues;
}
