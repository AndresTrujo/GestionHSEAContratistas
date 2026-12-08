import {
  jsaChecklists,
  jsaEnvironmental,
  jsaMaxSteps,
  jsaPermitQuestions,
  jsaRiskIds,
  jsaScale,
} from "@/config/jsa";
import type { WorkPermit } from "@/domain/permisos";

/**
 * Contenido capturado del JSA (FO-0066), sin acceso a datos: encabezado, preguntas de permisos, pasos del trabajo,
 * riesgos, listas de verificación y aspectos ambientales. Lo comparten la creación, la edición y (más adelante)
 * la sincronización de capturas sin conexión, para que las reglas de validación vivan en un solo lugar.
 */

export function read_form_text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Valores de un campo múltiple que pertenecen al catálogo; los demás se descartan. */
export function read_form_list(formData: FormData, name: string, validValues: string[]): string[] {
  return formData
    .getAll(name)
    .filter((value): value is string => typeof value === "string")
    .filter((value) => validValues.includes(value));
}

export type JsaContentResult =
  | { ok: true; fields: WorkPermit["fields"]; stepCount: number }
  | { ok: false; errorCode: "incomplete" };

/**
 * Valida y normaliza el contenido del JSA. No incluye la compañía del solicitante, los participantes ni el área:
 * esos dependen de la sesión y de la BD y los resuelve quien llama.
 * Los pasos vacíos se omiten y los demás se renumeran a partir de 1.
 */
export function parse_jsa_content(formData: FormData): JsaContentResult {
  const failure = { ok: false, errorCode: "incomplete" } as const;
  const fields: WorkPermit["fields"] = {
    date: read_form_text(formData, "date"),
    time: read_form_text(formData, "time"),
    jobName: read_form_text(formData, "jobName"),
    location: read_form_text(formData, "location"),
  };
  if (Object.values(fields).some((value) => !value)) return failure;

  for (const question of jsaPermitQuestions) {
    const answer = read_form_text(formData, question.field);
    if (answer !== "yes" && answer !== "no") return failure;
    fields[question.field] = answer;
  }

  const scale: number[] = [...jsaScale];
  let stepCount = 0;
  for (let row = 1; row <= jsaMaxSteps; row += 1) {
    const description = read_form_text(formData, `step${row}Description`);
    const hazards = read_form_text(formData, `step${row}Hazards`);
    const controls = read_form_text(formData, `step${row}Controls`);
    const probability = Number(read_form_text(formData, `step${row}P`));
    const severity = Number(read_form_text(formData, `step${row}S`));
    if (!description && !hazards && !controls) continue;

    const hazardIds = hazards.split(/[,\s]+/).filter(Boolean);
    const isValid =
      description &&
      controls &&
      hazardIds.length > 0 &&
      hazardIds.every((id) => jsaRiskIds.includes(id) || /^\d{1,2}$/.test(id)) &&
      scale.includes(probability) &&
      scale.includes(severity);
    if (!isValid) return failure;

    stepCount += 1;
    fields[`step${stepCount}Description`] = description;
    fields[`step${stepCount}Hazards`] = hazardIds.join(", ");
    fields[`step${stepCount}Controls`] = controls;
    fields[`step${stepCount}P`] = probability;
    fields[`step${stepCount}S`] = severity;
    fields[`step${stepCount}R`] = probability * severity;
  }
  if (stepCount === 0) return failure;
  fields.stepCount = stepCount;

  fields.risks = read_form_list(formData, "risks", jsaRiskIds).join(",");
  fields.checklists = read_form_list(
    formData,
    "checklists",
    jsaChecklists.map((item) => item.slug),
  ).join(",");
  fields.environmental = read_form_list(
    formData,
    "environmental",
    jsaEnvironmental.map((item) => item.slug),
  ).join(",");
  fields.environmentalOther = read_form_text(formData, "environmentalOther");

  return { ok: true, fields, stepCount };
}
