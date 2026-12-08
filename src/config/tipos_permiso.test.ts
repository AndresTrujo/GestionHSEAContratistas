import { describe, expect, it } from "vitest";
import type { WorkPermit } from "@/domain/permisos";
import {
  get_required_approvals,
  get_self_approval_role,
  is_approval_skipped,
  is_next_approval_signature,
  is_permit_author,
  is_self_approved,
} from "./tipos_permiso";

function make_permit(
  permitTypeSlug: string,
  signatures: WorkPermit["signatures"] = [],
): WorkPermit {
  return {
    id: "test-permit",
    permitTypeSlug,
    status: "submitted",
    requestedByEmployeeNumber: "100",
    providerId: null,
    signatures,
    fields: {},
    createdAt: new Date(0).toISOString(),
    createdBy: "100",
    updatedAt: new Date(0).toISOString(),
    updatedBy: "100",
  };
}

function add_signature(permit: WorkPermit, key: string): void {
  permit.signatures.push({
    key,
    employeeNumber: String(permit.signatures.length + 101),
    employeeName: key,
    signedAt: new Date().toISOString(),
    image: null,
  });
}

describe("secuencia de firmas de autorización", () => {
  it.each([
    {
      type: "trabajos-calientes",
      order: ["executor", "operational_manager", "tfs_executor", "hsea"],
    },
    {
      type: "trabajos-en-alturas",
      order: ["executor", "operational_manager", "medical_service", "hsea"],
    },
    {
      type: "espacios-confinados",
      order: ["requester", "operational_manager", "medical_service", "lookout"],
    },
    {
      type: "analisis-seguridad-jsa",
      order: ["executor", "operational_manager", "hsea"],
    },
  ])("desbloquea una por una las firmas de $type", ({ type, order }) => {
    const permit = make_permit(type);

    expect(is_next_approval_signature(permit, order[0]!)).toBe(true);
    for (let index = 1; index < order.length; index += 1) {
      expect(is_next_approval_signature(permit, order[index]!)).toBe(false);
      add_signature(permit, order[index - 1]!);
      expect(is_next_approval_signature(permit, order[index]!)).toBe(true);
    }
  });

  it("bloquea al responsable del área y a HSE del AST hasta que firmen todos los participantes", () => {
    const permit = make_permit("analisis-seguridad-jsa");
    permit.fields = {
      participantCount: 3,
      participant1Name: "Ana",
      participant2Name: "Luis",
    };
    add_signature(permit, "executor");
    add_signature(permit, "participant_1");
    expect(is_next_approval_signature(permit, "operational_manager")).toBe(false);

    add_signature(permit, "participant_2");
    expect(is_next_approval_signature(permit, "operational_manager")).toBe(true);
    expect(is_next_approval_signature(permit, "hsea")).toBe(false);

    add_signature(permit, "operational_manager");
    expect(is_next_approval_signature(permit, "hsea")).toBe(true);
  });

  it("omite Responsable del trabajo cuando la firma TFS no es necesaria", () => {
    const permit = make_permit("trabajos-calientes");
    permit.fields.requiresTfsWorkSignature = false;

    expect(is_next_approval_signature(permit, "executor")).toBe(true);
    add_signature(permit, "executor");
    expect(is_next_approval_signature(permit, "operational_manager")).toBe(true);
    add_signature(permit, "operational_manager");
    expect(is_next_approval_signature(permit, "tfs_executor")).toBe(false);
    expect(is_next_approval_signature(permit, "hsea")).toBe(true);
  });

  it("no incluye el cierre HSEA ni las verificaciones en la secuencia de autorización de confinados", () => {
    const permit = make_permit("espacios-confinados");
    expect(is_next_approval_signature(permit, "hsea")).toBe(true);
    expect(is_next_approval_signature(permit, "verification_1")).toBe(true);
  });

  it("no bloquea firmas adicionales fuera de la secuencia principal", () => {
    const permit = make_permit("trabajos-en-alturas");
    expect(is_next_approval_signature(permit, "verification_1")).toBe(true);
    expect(is_next_approval_signature(permit, "executor_participant_1")).toBe(true);
  });
});

describe("JSA autorizado por Field Service", () => {
  function make_self_approved_jsa(): WorkPermit {
    const permit = make_permit("analisis-seguridad-jsa");
    permit.fields = { selfApprovalFise: true, participantCount: 2, participant1Name: "Ana", participant2Name: "Luis" };
    return permit;
  }

  it("el responsable del trabajo espera a que firmen todos los participantes", () => {
    const permit = make_self_approved_jsa();
    expect(is_next_approval_signature(permit, "executor")).toBe(false);
    add_signature(permit, "participant_1");
    expect(is_next_approval_signature(permit, "executor")).toBe(false);
    add_signature(permit, "participant_2");
    expect(is_next_approval_signature(permit, "executor")).toBe(true);
  });

  it("nunca pide las firmas del responsable del área ni de HSE", () => {
    const permit = make_self_approved_jsa();
    add_signature(permit, "participant_1");
    add_signature(permit, "participant_2");
    add_signature(permit, "executor");
    expect(is_next_approval_signature(permit, "operational_manager")).toBe(false);
    expect(is_next_approval_signature(permit, "hsea")).toBe(false);
  });

  it("sin la marca de Field Service conserva el flujo completo", () => {
    const permit = make_self_approved_jsa();
    permit.fields.selfApprovalFise = false;
    expect(is_next_approval_signature(permit, "executor")).toBe(true);
    add_signature(permit, "executor");
    add_signature(permit, "participant_1");
    add_signature(permit, "participant_2");
    expect(is_next_approval_signature(permit, "operational_manager")).toBe(true);
  });
});

describe("autoautorización de Field Service", () => {
  const approvals = {
    "trabajos-en-alturas": { first: "executor", skipped: ["operational_manager", "medical_service", "hsea"] },
    "trabajos-calientes": { first: "executor", skipped: ["operational_manager", "tfs_executor", "hsea"] },
    "espacios-confinados": { first: "requester", skipped: ["operational_manager", "medical_service"] },
    "analisis-seguridad-jsa": { first: "executor", skipped: ["operational_manager", "hsea"] },
  } as const;

  it.each(Object.entries(approvals))("%s: solo la firma del autor autoriza y las demás quedan fuera", (type, rule) => {
    const permit = make_permit(type);
    permit.fields.selfApprovalFise = true;
    expect(is_self_approved(permit)).toBe(true);
    expect(get_self_approval_role(type)).toBe(rule.first);
    const list = [{ key: rule.first }, ...rule.skipped.map((key) => ({ key }))];
    expect(get_required_approvals(permit, list).map((item) => item.key)).toEqual([rule.first]);
    for (const key of rule.skipped) {
      expect(is_approval_skipped(permit, key)).toBe(true);
      expect(is_next_approval_signature(permit, key)).toBe(false);
    }
    if (type !== "analisis-seguridad-jsa") expect(is_next_approval_signature(permit, rule.first)).toBe(true);
  });

  it("un permiso normal conserva el flujo completo", () => {
    const permit = make_permit("trabajos-en-alturas");
    expect(is_self_approved(permit)).toBe(false);
    expect(is_approval_skipped(permit, "hsea")).toBe(false);
    expect(is_next_approval_signature(permit, "operational_manager")).toBe(false);
    add_signature(permit, "executor");
    expect(is_next_approval_signature(permit, "operational_manager")).toBe(true);
  });

  it("el vigía de confinados sigue firmable por el autor tras su autorización", () => {
    const permit = make_permit("espacios-confinados");
    permit.fields.selfApprovalFise = true;
    expect(is_next_approval_signature(permit, "lookout")).toBe(false);
    add_signature(permit, "requester");
    expect(is_next_approval_signature(permit, "lookout")).toBe(true);
  });

  it("el flag no aplica a formatos sin autoautorización", () => {
    const permit = make_permit("ingreso-telefono-celular");
    permit.fields.selfApprovalFise = true;
    expect(is_self_approved(permit)).toBe(false);
  });

  it("solo el autor se reconoce como tal", () => {
    const permit = make_permit("trabajos-en-alturas");
    expect(is_permit_author(permit, "100")).toBe(true);
    expect(is_permit_author(permit, "200")).toBe(false);
  });
});
