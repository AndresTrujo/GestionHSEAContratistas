import { documentTypes, type WorkTypeCode } from "@/config/documentos_contratista";
import { jsaMaxParticipants, jsaPermitQuestions, jsaPermitWorkTypes } from "@/config/jsa";
import type { RequirementStatus } from "@/domain/contratistas";
import { entries_to_form_data, type CaptureEntry } from "./entradas";
import type { OfflinePackage } from "./tipos";

/** Un colaborador de contratista al que le falta alguna certificación que exige el trabajo del JSA. */
export interface OfflineCertificationIssue {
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
 * Misma regla que `find_jsa_certification_issues` (servidor), evaluada sobre el paquete descargado y con la fecha
 * de captura (D10): un DC-3 aprobado cuya vigencia terminó antes de la captura cuenta como vencido. El servidor
 * vuelve a validar al sincronizar.
 */
export function find_offline_certification_issues(
  entries: readonly CaptureEntry[],
  offlinePackage: OfflinePackage,
  capturedAt: string,
): OfflineCertificationIssue[] {
  const formData = entries_to_form_data(entries);
  const required: WorkTypeCode[] = [];
  for (const question of jsaPermitQuestions) {
    const workType = jsaPermitWorkTypes[question.field];
    if (formData.get(question.field) === "yes" && workType && !required.includes(workType)) required.push(workType);
  }
  if (required.length === 0) return [];

  const providerId = Number(String(formData.get("providerId") ?? "").trim());
  if (!Number.isSafeInteger(providerId) || providerId <= 0) return [];
  const provider = offlinePackage.providers.find((item) => item.id === providerId);
  if (!provider) return [];

  const captureDay = capturedAt.slice(0, 10);
  const workDay = String(formData.get("date") ?? "");
  // JSA con fecha pasada: cuenta la vigencia del día del trabajo, no la de hoy.
  const referenceDay = /^\d{4}-\d{2}-\d{2}$/.test(workDay) && workDay < captureDay ? workDay : captureDay;
  const rawCount = Number(String(formData.get("participantCount") ?? ""));
  const participantCount = Number.isInteger(rawCount) && rawCount >= jsaMaxParticipants && rawCount <= 100 ? rawCount : jsaMaxParticipants;
  const issues: OfflineCertificationIssue[] = [];
  const checked = new Set<number>();

  for (let position = 1; position <= participantCount; position += 1) {
    const raw = String(formData.get(`participantStaff${position}`) ?? "").trim();
    const member = raw ? provider.staff.find((candidate) => String(candidate.id) === raw) : undefined;
    if (!member || checked.has(member.id)) continue;
    checked.add(member.id);

    const missing: string[] = [];
    for (const workType of required) {
      const type = documentTypes.find((item) => item.workTypeCode === workType);
      if (!type) continue;
      const requirement = member.certifications.find((item) => item.documentTypeCode === type.code);
      const expired = requirement?.validUntil != null && requirement.validUntil < referenceDay;
      if (requirement?.status === "APROBADO" && !expired) continue;
      if (requirement?.status === "VENCIDO" && requirement.validUntil != null && !expired) continue;
      if (!member.workTypes.includes(workType) && !requirement) {
        missing.push(`${type.label}: el trabajo no está declarado en su perfil`);
        continue;
      }
      const status = requirement ? (expired ? statusText.VENCIDO : statusText[requirement.status]) : "el trabajo no está declarado en su perfil";
      missing.push(`${type.label}: ${status}`);
    }
    if (missing.length > 0) issues.push({ name: member.name, missing });
  }
  return issues;
}
