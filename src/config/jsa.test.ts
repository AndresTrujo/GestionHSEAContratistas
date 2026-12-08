import { describe, expect, it } from "vitest";
import { jsaHazards, offlineStepHazardNumbers } from "./jsa";

describe("offlineStepHazardNumbers", () => {
  it("apunta a las categorías pedidas para el selector de cada paso sin conexión", () => {
    const names = offlineStepHazardNumbers.map((number) => jsaHazards.find((hazard) => hazard.number === number)?.name);
    expect(names).toEqual([
      "Condiciones de clima extremo",
      "Eléctrico",
      "Empujar y tirar",
      "Espacios confinados",
      "Levantamiento y transporte",
      "Resbalones, tropezones y caídas",
      "Ruido",
      "Tareas y herramientas manuales",
      "Trabajos en alturas",
    ]);
  });
});
