import { describe, expect, it } from "vitest";
import { find_offline_certification_issues } from "./certificaciones";
import { search_offline_employees } from "./cliente/busqueda";
import { entries_from_form_data, entries_to_form_data, is_entries } from "./entradas";
import type { OfflinePackage } from "./tipos";

const offlinePackage = {
  providers: [
    {
      id: 7,
      name: "Contratista",
      staff: [
        {
          id: 1,
          name: "Ana",
          semaphore: "VERDE",
          workTypes: ["ALTURAS"],
          certifications: [{ documentTypeCode: "DC3_ALTURAS", status: "APROBADO", validUntil: "2026-12-10" }],
        },
        { id: 2, name: "Beto", semaphore: "VERDE", workTypes: [], certifications: [] },
      ],
    },
  ],
} as unknown as OfflinePackage;

describe("entradas de captura", () => {
  it("convierte un FormData en pares y de regreso", () => {
    const form = new FormData();
    form.append("a", "1");
    form.append("checklists", "x");
    form.append("checklists", "y");
    const entries = entries_from_form_data(form);
    expect(entries).toEqual([["a", "1"], ["checklists", "x"], ["checklists", "y"]]);
    expect(entries_to_form_data(entries).getAll("checklists")).toEqual(["x", "y"]);
    expect(is_entries(entries)).toBe(true);
    expect(is_entries([["a", 1]])).toBe(false);
    expect(is_entries("x")).toBe(false);
  });
});

describe("certificaciones sin conexión (D10: fecha de captura)", () => {
  const base: [string, string][] = [["permitHeights", "yes"], ["providerId", "7"], ["participantStaff1", "1"], ["participantStaff2", "2"]];

  it("acepta el DC-3 vigente el día de la captura y reporta a quien no tiene el trabajo declarado", () => {
    const issues = find_offline_certification_issues(base, offlinePackage, "2026-12-10T08:00:00.000Z");
    expect(issues.map((issue) => issue.name)).toEqual(["Beto"]);
  });

  it("marca como vencido un DC-3 cuya vigencia terminó antes de la captura", () => {
    const issues = find_offline_certification_issues(base, offlinePackage, "2026-12-11T08:00:00.000Z");
    expect(issues.map((issue) => issue.name)).toEqual(["Ana", "Beto"]);
    expect(issues[0]?.missing[0]).toContain("vencido");
  });

  it("no valida nada si el trabajo no requiere permiso o no hay contratista", () => {
    expect(find_offline_certification_issues([["permitHeights", "no"], ["providerId", "7"]], offlinePackage, "2026-12-10T00:00:00.000Z")).toEqual([]);
    expect(find_offline_certification_issues([["permitHeights", "yes"]], offlinePackage, "2026-12-10T00:00:00.000Z")).toEqual([]);
  });
});

describe("búsqueda de empleados sin conexión", () => {
  const employees = [
    { employeeNumber: "101", name: "José Pérez", job: "FIELD SERVICES I", department: "Servicio en campo" },
    { employeeNumber: "102", name: "Ana López", job: "HSE", department: "HSEA" },
  ];

  it("ignora acentos y mayúsculas, y exige 2 caracteres", () => {
    expect(search_offline_employees(employees, "jose perez").map((e) => e.employeeNumber)).toEqual(["101"]);
    expect(search_offline_employees(employees, "FIELD").map((e) => e.employeeNumber)).toEqual(["101"]);
    expect(search_offline_employees(employees, "a")).toEqual([]);
    expect(search_offline_employees(employees, "102")).toHaveLength(1);
  });
});
