import { describe, expect, it } from "vitest";
import { ValidationError } from "./errores";
import { normalize_employee_identity, normalize_tax_id } from "./validaciones";

describe("normalize_tax_id", () => {
  it("acepta el RFC y lo pasa a mayúsculas", () => {
    expect(normalize_tax_id(" abc010101ab1 ")).toBe("ABC010101AB1");
    expect(normalize_tax_id("PEPJ010101AB1")).toBe("PEPJ010101AB1");
  });

  it("acepta el EIN de EE. UU. con o sin guion y lo guarda en una sola forma", () => {
    expect(normalize_tax_id("84-1020317")).toBe("84-1020317");
    expect(normalize_tax_id("841020317")).toBe("84-1020317");
  });

  it.each(["", "84-102031", "84-10203177", "8-41020317", "ABC-010101-AB1"])("rechaza %j", (value) => {
    expect(() => normalize_tax_id(value)).toThrow(ValidationError);
  });
});

describe("normalize_employee_identity", () => {
  const curp = "PEPJ010101HDFRRN09";
  const nss = "12345678901";

  it("exige CURP y NSS cuando no hay pasaporte", () => {
    expect(normalize_employee_identity({ curp: curp.toLowerCase(), nss })).toEqual({ curp, nss, passport: null });
    expect(() => normalize_employee_identity({ curp: null, nss: null })).toThrow(ValidationError);
    expect(() => normalize_employee_identity({ curp, nss: null })).toThrow(ValidationError);
  });

  it("acepta solo el pasaporte y lo normaliza", () => {
    expect(normalize_employee_identity({ curp: null, nss: null, passport: " a1234-5678 " })).toEqual({
      curp: null,
      nss: null,
      passport: "A12345678",
    });
  });

  it("rechaza pasaporte junto con CURP o NSS, o con formato inválido", () => {
    expect(() => normalize_employee_identity({ curp, nss, passport: "A12345678" })).toThrow(ValidationError);
    expect(() => normalize_employee_identity({ curp: null, nss: null, passport: "ABCDEFGH" })).toThrow(ValidationError);
    expect(() => normalize_employee_identity({ curp: null, nss: null, passport: nss })).toThrow(ValidationError);
  });
});
