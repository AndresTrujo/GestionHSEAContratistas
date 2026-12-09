import {
  get_step_residual_field,
  jsaChecklists,
  jsaEnvironmental,
  jsaMaxSteps,
  jsaPermitQuestions,
  jsaRiskCountermeasureIds,
  jsaRiskIds,
  jsaScale,
  requires_residual_risk,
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
  | { ok: false; errorCode: "incomplete" | "unmitigatedRisk" };

export interface JsaContentOptions {
  /**
   * Acepta pasos con riesgo inaceptable sin riesgo residual válido. Solo para mostrar o precargar capturas guardadas
   * antes de esta regla; crear, editar y sincronizar siempre la exigen.
   */
  allowUnmitigated?: boolean;
}

/**
 * Riesgo residual capturado para un paso con riesgo inaceptable: P y S de la escala, R por debajo del umbral y al menos
 * una contramedida (o una descripción de la medida aplicada). `null` si falta algo.
 */
export function read_step_residual(
  formData: FormData,
  row: number,
): { probability: number; severity: number; risk: number; measures: string[]; notes: string } | null {
  const scale: number[] = [...jsaScale];
  const probability = Number(read_form_text(formData, get_step_residual_field(row, "P")));
  const severity = Number(read_form_text(formData, get_step_residual_field(row, "S")));
  const measures = read_form_list(formData, get_step_residual_field(row, "Measures"), jsaRiskCountermeasureIds);
  const notes = read_form_text(formData, get_step_residual_field(row, "Notes"));
  if (!scale.includes(probability) || !scale.includes(severity)) return null;
  const risk = probability * severity;
  if (requires_residual_risk(risk) || (measures.length === 0 && !notes)) return null;
  return { probability, severity, risk, measures: Array.from(new Set(measures)), notes };
}

/**
 * Valida y normaliza el contenido del JSA. No incluye la compañía del solicitante, los participantes ni el área:
 * esos dependen de la sesión y de la BD y los resuelve quien llama.
 * Los pasos vacíos se omiten y los demás se renumeran a partir de 1.
 */
export function parse_jsa_content(formData: FormData, options: JsaContentOptions = {}): JsaContentResult {
  const failure = { ok: false, errorCode: "incomplete" } as const;
  let unmitigated = false;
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

    // Riesgo inaceptable: se guarda el residual (contramedidas y P × S recalculados) junto al riesgo inicial.
    if (requires_residual_risk(probability * severity)) {
      const residual = read_step_residual(formData, row);
      if (residual) {
        fields[get_step_residual_field(stepCount, "P")] = residual.probability;
        fields[get_step_residual_field(stepCount, "S")] = residual.severity;
        fields[get_step_residual_field(stepCount, "R")] = residual.risk;
        fields[get_step_residual_field(stepCount, "Measures")] = residual.measures.join(",");
        fields[get_step_residual_field(stepCount, "Notes")] = residual.notes;
      } else {
        unmitigated = true;
      }
    }
  }
  if (stepCount === 0) return failure;
  if (unmitigated && !options.allowUnmitigated) return { ok: false, errorCode: "unmitigatedRisk" };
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
