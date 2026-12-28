import { describe, expect, it } from "vitest";
import { ValidationError } from "./errores";
import { normalize_tax_id } from "./validaciones";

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
