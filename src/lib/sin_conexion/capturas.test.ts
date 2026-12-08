import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ redirect: () => undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
const sessionHolder = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/lib/auth/sesion", () => ({ get_session: async () => sessionHolder.current }));
vi.mock("@/lib/notificaciones/avisos", () => ({ notify_permit_created: () => undefined, notify_permit_signed: () => undefined }));

import type { EmployeeSession } from "@/lib/auth/sesion";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { confinedChecklistIds, confinedGases, confinedRiskCategories, get_confined_check_field } from "@/config/espacios_confinados";
import { get_heights_checklist_field, heightsChecklistItems } from "@/config/trabajos_alturas";
import { get_checklist_field, hotWorkChecklistItems } from "@/config/trabajos_calientes";
import { create_offline_grant } from "./autorizacion";
import { compute_content_hash } from "./entradas";
import { parse_capture_payload, process_capture } from "./capturas";
import { offlineSchemaVersion, type CapturePayload } from "./tipos";

const session: EmployeeSession = {
  kind: "EMPLEADO",
  employeeNumber: "FISE1",
  name: "Field Service",
  jobTitle: "Técnico",
  roleCodes: ["FISE"],
  permissions: ["sin_conexion:usar"],
};
const deviceId = "d1d1d1d1-0000-4000-8000-000000000001";
const now = new Date("2026-12-20T12:00:00.000Z");

function make_payload(overrides: Partial<CapturePayload> = {}, extra: [string, string][] = []): CapturePayload {
  return {
    schemaVersion: offlineSchemaVersion,
    clientId: crypto.randomUUID(),
    permitTypeSlug: "analisis-seguridad-jsa",
    deviceId,
    capturedAt: "2026-12-20T09:00:00.000Z",
    provisionalFolio: "JSA-OFF-D1D1-001",
    dataVersion: "v1",
    offlineGrant: create_offline_grant({ employeeNumber: session.employeeNumber, deviceId, issuedAt: "2026-12-01T00:00:00.000Z" }),
    events: [],
    entries: [
      ["date", "2026-12-20"],
      ["time", "09:00"],
      ["jobName", "Cambio de motor"],
      ["location", "Línea 3"],
      ["permitHeights", "no"],
      ["permitConfined", "no"],
      ["permitHot", "no"],
      ["permitHazardous", "yes"],
      ["step1Description", "Bloqueo de energía"],
      ["step1Hazards", "1.1"],
      ["step1Controls", "Candado"],
      ["step1P", "2"],
      ["step1S", "3"],
      ["participant1Name", "Ayudante"],
      ["participant1Job", "Técnico"],
      ["participant1Company", "TFS"],
      ["departmentId", "24"],
      ...extra,
    ],
    ...overrides,
  };
}

beforeAll(async () => {
  sessionHolder.current = session;
  await get_repositories().offlineDevices.register({ deviceId, employeeNumber: session.employeeNumber, platform: "Android" });
});

describe("process_capture", () => {
  it("crea el permiso con origen offline y folio definitivo, y no duplica al reenviar", async () => {
    const payload = make_payload();
    const first = await process_capture(session, payload, now);
    expect(first.status).toBe("synced");
    if (first.status !== "synced") return;
    expect(first.folio).toMatch(/^JSA-2026-\d{4}$/);

    const permit = await get_repositories().permits.get_by_id(first.permitId);
    expect(permit?.offline).toMatchObject({ clientId: payload.clientId, deviceId, provisionalFolio: "JSA-OFF-D1D1-001" });
    expect(permit?.fields.selfApprovalFise).toBe(true);

    const second = await process_capture(session, payload, now);
    expect(second).toMatchObject({ status: "synced", permitId: first.permitId, folio: first.folio });
    const all = await get_repositories().permits.list_by_type("analisis-seguridad-jsa");
    expect(all.filter((item) => item.offline?.clientId === payload.clientId)).toHaveLength(1);
  });

  it("rechaza el grant de otro empleado, un dispositivo desconocido o un rol sin FISE", async () => {
    const other = { ...session, employeeNumber: "OTRO" };
    expect(await process_capture(other, make_payload(), now)).toEqual({ status: "rejected", errorCode: "grant_employee" });
    const unknownDevice = "d1d1d1d1-0000-4000-8000-000000000099";
    const unknown = make_payload({
      deviceId: unknownDevice,
      offlineGrant: create_offline_grant({ employeeNumber: session.employeeNumber, deviceId: unknownDevice, issuedAt: "2026-12-01T00:00:00.000Z" }),
    });
    expect(await process_capture(session, unknown, now)).toEqual({ status: "rejected", errorCode: "device_unknown" });
    expect(await process_capture({ ...session, roleCodes: [] }, make_payload(), now)).toEqual({ status: "rejected", errorCode: "not_allowed" });
    expect(await process_capture(session, make_payload({ offlineGrant: "x.y" }), now)).toEqual({ status: "rejected", errorCode: "grant_invalid" });
  });

  it("acepta lo capturado antes de revocar el dispositivo y rechaza lo capturado después", async () => {
    const revokedDevice = "d1d1d1d1-0000-4000-8000-000000000002";
    const repositories = get_repositories();
    await repositories.offlineDevices.register({ deviceId: revokedDevice, employeeNumber: session.employeeNumber, platform: "iOS" });
    const revoked = await repositories.offlineDevices.revoke(revokedDevice, "ADMIN");
    const revokedAt = new Date(revoked?.revokedAt ?? now).getTime();
    const grant = create_offline_grant({ employeeNumber: session.employeeNumber, deviceId: revokedDevice, issuedAt: "2026-12-01T00:00:00.000Z" });

    const before = make_payload({ deviceId: revokedDevice, offlineGrant: grant, capturedAt: new Date(revokedAt - 60_000).toISOString() });
    expect((await process_capture(session, before, new Date(revokedAt + 60_000))).status).toBe("synced");
    const after = make_payload({ deviceId: revokedDevice, offlineGrant: grant, capturedAt: new Date(revokedAt + 1000).toISOString() });
    expect(await process_capture(session, after, new Date(revokedAt + 60_000))).toEqual({ status: "rejected", errorCode: "device_revoked" });
  });

  it("rechaza un reloj adelantado más de un día", async () => {
    const future = make_payload({ capturedAt: "2026-12-25T09:00:00.000Z" });
    expect(await process_capture(session, future, now)).toEqual({ status: "rejected", errorCode: "clock_invalid" });
  });

  it("devuelve el error de contenido del formulario como rechazo editable", async () => {
    const invalid = make_payload({ entries: [["jobName", "Sin pasos"]] });
    const result = await process_capture(session, invalid, now);
    expect(result.status).toBe("rejected");
  });
});

const pngImage = "data:image/png;base64,iVBORw0KGgo=";

describe("firmas capturadas sin conexión", () => {
  it("aplica la firma del participante con su huella, la conserva como offline y no se repite", async () => {
    const base = make_payload();
    const contentHash = await compute_content_hash(base.entries);
    const eventId = crypto.randomUUID();
    const payload: CapturePayload = {
      ...base,
      events: [{ eventId, type: "sign", key: "participant_1", image: pngImage, capturedAt: "2026-12-20T09:30:00.000Z", contentHash }],
    };
    const first = await process_capture(session, payload, now);
    expect(first).toMatchObject({ status: "synced", events: [{ eventId, result: "aplicado" }] });
    if (first.status !== "synced") return;

    const permit = await get_repositories().permits.get_by_id(first.permitId);
    const signature = permit?.signatures.find((item) => item.key === "participant_1");
    expect(signature).toMatchObject({ origin: "offline", capturedAt: "2026-12-20T09:30:00.000Z", capturedBy: session.employeeNumber });

    const again = await process_capture(session, payload, now);
    expect(again).toMatchObject({ status: "synced", events: [{ eventId, result: "duplicado" }] });
    expect(permit?.signatures.filter((item) => item.key === "participant_1")).toHaveLength(1);
  });

  it("rechaza la firma si el contenido cambió y deja el permiso creado con observaciones", async () => {
    const base = make_payload();
    const eventId = crypto.randomUUID();
    const payload: CapturePayload = {
      ...base,
      events: [{ eventId, type: "sign", key: "participant_1", image: pngImage, capturedAt: "2026-12-20T09:30:00.000Z", contentHash: "otra-huella" }],
    };
    const result = await process_capture(session, payload, now);
    expect(result).toMatchObject({ status: "synced_with_issues", events: [{ eventId, result: "rechazado", errorCode: "content_mismatch" }] });
  });
});

const headerEntries: [string, string][] = [
  ["date", "2026-12-20"],
  ["workArea", "Planta"],
  ["startTime", "08:00"],
  ["endTime", "12:00"],
  ["executor1", "Ejecutante Uno"],
  ["departmentId", "24"],
];

function entries_for(slug: string): [string, string][] {
  if (slug === "trabajos-en-alturas") {
    return [
      ...headerEntries,
      ["department", "TFS"],
      ["description", "Trabajo en techo"],
      ...heightsChecklistItems.map((item): [string, string] => [get_heights_checklist_field(item.id), "yes"]),
    ];
  }
  if (slug === "trabajos-calientes") {
    return [
      ...headerEntries,
      ["department", "TFS"],
      ["description", "Soldadura"],
      ["requesterName", "Solicitante"],
      ["requesterPosition", "Técnico"],
      ["activities", "welding"],
      ...hotWorkChecklistItems.map((item): [string, string] => [get_checklist_field(item.number), "yes"]),
    ];
  }
  return [
    ...headerEntries,
    ["company", "TFS"],
    ["task", "Inspección"],
    ["spaceNumber", "T-1"],
    ["riskType", "I"],
    ["location", "Tanque"],
    ["position", "Dentro"],
    ["emergencyContact", "Contacto"],
    ["emergencyPhone", "5555555555"],
    ["monitoringMode", "permanent"],
    ["airChanges", "10"],
    ["ventilationTime", "00:30"],
    ...confinedRiskCategories.map((category): [string, string] => [category.key, "none"]),
    ...confinedChecklistIds.map((id): [string, string] => [get_confined_check_field(id), "yes"]),
    ...confinedGases.map((gas): [string, string] => [`initial_${gas.key}`, "0"]),
  ];
}

describe("captura de alturas, caliente y confinado", () => {
  for (const slug of ["trabajos-en-alturas", "trabajos-calientes", "espacios-confinados"]) {
    it(`crea ${slug} con origen offline una sola vez`, async () => {
      const payload = make_payload({ permitTypeSlug: slug, entries: entries_for(slug) });
      const first = await process_capture(session, payload, now);
      expect(first).toMatchObject({ status: "synced" });
      if (first.status !== "synced") return;
      const permit = await get_repositories().permits.get_by_id(first.permitId);
      expect(permit).toMatchObject({ permitTypeSlug: slug, offline: { clientId: payload.clientId } });
      expect(permit?.fields.selfApprovalFise).toBe(true);
      const again = await process_capture(session, payload, now);
      expect(again).toMatchObject({ status: "synced", permitId: first.permitId });
    });
  }

  it("rechaza una firma de rol sin autorización por área, sin dejar de crear el permiso", async () => {
    const slug = "trabajos-en-alturas";
    const entries = entries_for(slug);
    const base = make_payload({ permitTypeSlug: slug, entries });
    const eventId = crypto.randomUUID();
    const payload: CapturePayload = {
      ...base,
      events: [{ eventId, type: "sign", key: "executor", image: pngImage, capturedAt: "2026-12-20T09:30:00.000Z", contentHash: await compute_content_hash(entries) }],
    };
    const result = await process_capture(session, payload, now);
    expect(result.status).toBe("synced_with_issues");
  });
});

describe("parse_capture_payload", () => {
  it("exige forma válida y solo el JSA", () => {
    expect(parse_capture_payload(make_payload()).ok).toBe(true);
    expect(parse_capture_payload({}).ok).toBe(false);
    expect(parse_capture_payload({ ...make_payload(), permitTypeSlug: "otro" })).toEqual({ ok: false, errorCode: "permit_type_unsupported" });
    expect(parse_capture_payload({ ...make_payload(), clientId: "no-uuid" })).toEqual({ ok: false, errorCode: "invalid_payload" });
    expect(parse_capture_payload({ ...make_payload(), schemaVersion: 99 })).toEqual({ ok: false, errorCode: "schema_unsupported" });
  });
});
