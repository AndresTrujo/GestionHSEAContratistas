import { describe, expect, it } from "vitest";
import { jsaMaxSteps, jsaRiskIds } from "@/config/jsa";
import { parse_jsa_content } from "./jsa_contenido";

const riskId = jsaRiskIds[0] ?? "1.1";

function make_form(overrides: Record<string, string | string[]> = {}): FormData {
  const values: Record<string, string | string[]> = {
    date: "2026-12-07",
    time: "08:30",
    jobName: "Cambio de motor",
    location: "Línea 3",
    permitHeights: "no",
    permitConfined: "no",
    permitHot: "no",
    permitHazardous: "yes",
    step1Description: "Bloqueo de energía",
    step1Hazards: riskId,
    step1Controls: "Candado y etiqueta",
    step1P: "2",
    step1S: "3",
    ...overrides,
  };
  const formData = new FormData();
  for (const [name, value] of Object.entries(values)) {
    for (const item of Array.isArray(value) ? value : [value]) formData.append(name, item);
  }
  return formData;
}

describe("parse_jsa_content", () => {
  it("normaliza un JSA válido y calcula R = P × S", () => {
    const result = parse_jsa_content(make_form());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.stepCount).toBe(1);
    expect(result.fields).toMatchObject({
      date: "2026-12-07",
      jobName: "Cambio de motor",
      permitHazardous: "yes",
      step1Hazards: riskId,
      step1P: 2,
      step1S: 3,
      step1R: 6,
      stepCount: 1,
      environmentalOther: "",
    });
  });

  it("omite las filas vacías y renumera los pasos", () => {
    const result = parse_jsa_content(make_form({
      step1Description: "",
      step1Hazards: "",
      step1Controls: "",
      step3Description: "Izaje",
      step3Hazards: `${riskId}, 7`,
      step3Controls: "Grúa certificada",
      step3P: "1",
      step3S: "4",
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.stepCount).toBe(1);
    expect(result.fields.step1Description).toBe("Izaje");
    expect(result.fields.step1Hazards).toBe(`${riskId}, 7`);
    expect(result.fields.step3Description).toBeUndefined();
  });

  it("rechaza un JSA sin pasos", () => {
    const result = parse_jsa_content(make_form({ step1Description: "", step1Hazards: "", step1Controls: "" }));
    expect(result).toEqual({ ok: false, errorCode: "incomplete" });
  });

  it("rechaza un paso incompleto, un peligro inexistente o una escala fuera de rango", () => {
    expect(parse_jsa_content(make_form({ step1Controls: "" })).ok).toBe(false);
    expect(parse_jsa_content(make_form({ step1Hazards: "peligro-falso" })).ok).toBe(false);
    expect(parse_jsa_content(make_form({ step1P: "5" })).ok).toBe(false);
    expect(parse_jsa_content(make_form({ step1S: "0" })).ok).toBe(false);
  });

  it("rechaza encabezado incompleto o preguntas de permisos sin responder", () => {
    expect(parse_jsa_content(make_form({ location: "  " })).ok).toBe(false);
    expect(parse_jsa_content(make_form({ permitHot: "" })).ok).toBe(false);
  });

  it("solo conserva valores de catálogo en riesgos, listas y aspectos ambientales", () => {
    const result = parse_jsa_content(make_form({
      risks: [riskId, "no-existe"],
      checklists: ["scaffold", "otra"],
      environmental: ["water", "x"],
      environmentalOther: "  Ruido  ",
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.fields.risks).toBe(riskId);
    expect(result.fields.checklists).toBe("scaffold");
    expect(result.fields.environmental).toBe("water");
    expect(result.fields.environmentalOther).toBe("Ruido");
  });

  it("ignora pasos más allá del máximo del formato", () => {
    const result = parse_jsa_content(make_form({
      [`step${jsaMaxSteps + 1}Description`]: "Fuera de rango",
      [`step${jsaMaxSteps + 1}Hazards`]: riskId,
      [`step${jsaMaxSteps + 1}Controls`]: "N/A",
      [`step${jsaMaxSteps + 1}P`]: "1",
      [`step${jsaMaxSteps + 1}S`]: "1",
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.stepCount).toBe(1);
  });
});
