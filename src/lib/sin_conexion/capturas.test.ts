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
import { order_capture_events, parse_capture_payload, process_capture } from "./capturas";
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

async function create_approved(slug: string): Promise<{ payload: CapturePayload; permitId: string }> {
  const payload = make_payload({ permitTypeSlug: slug, entries: entries_for(slug) });
  const created = await process_capture(session, payload, now);
  if (created.status !== "synced") throw new Error("no se creó");
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(created.permitId);
  if (!permit) throw new Error("sin permiso");
  // La firma de rol necesita asignaciones por área; aquí se deja el permiso ya autorizado.
  await repositories.permits.save({ ...permit, status: "approved", signatures: [{ key: "executor", employeeNumber: "FISE1", signedAt: "2026-12-20T09:05:00.000Z", capturedAt: "2026-12-20T09:05:00.000Z", origin: "offline", image: null }] });
  return { payload, permitId: created.permitId };
}

describe("operación sin conexión (verificaciones, lecturas, movimientos, cierre)", () => {
  it("firma la verificación 1 de alturas y luego cierra el permiso", async () => {
    const { payload, permitId } = await create_approved("trabajos-en-alturas");
    const hash = await compute_content_hash(payload.entries);
    const verification = { eventId: crypto.randomUUID(), type: "sign" as const, key: "verification_1", image: pngImage, capturedAt: "2026-12-20T10:00:00.000Z", contentHash: hash };
    const close = { eventId: crypto.randomUUID(), type: "close" as const, capturedAt: "2026-12-20T11:00:00.000Z" };
    const result = await process_capture(session, { ...payload, events: [verification, close] }, now);
    expect(result).toMatchObject({ status: "synced", events: [{ result: "aplicado" }, { result: "aplicado" }] });
    const permit = await get_repositories().permits.get_by_id(permitId);
    expect(permit?.status).toBe("closed");
    expect(permit?.fields.closedAt).toBe("2026-12-20T11:00:00.000Z");
    // Reenviar no repite nada.
    const again = await process_capture(session, { ...payload, events: [verification, close] }, now);
    expect(again).toMatchObject({ events: [{ result: "duplicado" }, { result: "duplicado" }] });
  });

  it("el autor recaba la firma del ejecutante en su dispositivo (D4)", async () => {
    const slug = "trabajos-en-alturas";
    const entries = entries_for(slug);
    const base = make_payload({ permitTypeSlug: slug, entries });
    const event = { eventId: crypto.randomUUID(), type: "sign" as const, key: "executor_participant_1", image: pngImage, capturedAt: "2026-12-20T09:20:00.000Z", contentHash: await compute_content_hash(entries) };
    const result = await process_capture(session, { ...base, events: [event] }, now);
    expect(result).toMatchObject({ status: "synced", events: [{ result: "aplicado" }] });
    if (result.status !== "synced") return;
    const permit = await get_repositories().permits.get_by_id(result.permitId);
    expect(permit?.signatures.find((item) => item.key === "executor_participant_1")).toMatchObject({ origin: "offline", capturedBy: session.employeeNumber });
  });

  it("aplica la revalidación de alturas con sus horas y rechaza una inválida", async () => {
    const { payload, permitId } = await create_approved("trabajos-en-alturas");
    const hash = await compute_content_hash(payload.entries);
    const base = { type: "sign" as const, key: "extension", image: pngImage, capturedAt: "2026-12-20T17:00:00.000Z", contentHash: hash };
    const invalid = { ...base, eventId: crypto.randomUUID(), extension: { hours: 9, from: "18:00", to: "22:00" } };
    const valid = { ...base, eventId: crypto.randomUUID(), extension: { hours: 3, from: "18:00", to: "21:00" } };
    const result = await process_capture(session, { ...payload, events: [invalid, valid] }, now);
    expect(result).toMatchObject({ status: "synced_with_issues", events: [{ errorCode: "extension" }, { result: "aplicado" }] });
    const permit = await get_repositories().permits.get_by_id(permitId);
    expect(permit?.fields).toMatchObject({ extensionHours: 3, extensionFrom: "18:00", extensionTo: "21:00" });
  });

  it("rechaza la verificación 2 sin la 1, y una verificación fuera de la vigencia del día", async () => {
    const { payload } = await create_approved("trabajos-en-alturas");
    const hash = await compute_content_hash(payload.entries);
    const second = { eventId: crypto.randomUUID(), type: "sign" as const, key: "verification_2", image: pngImage, capturedAt: "2026-12-20T10:00:00.000Z", contentHash: hash };
    const nextDay = { eventId: crypto.randomUUID(), type: "sign" as const, key: "verification_1", image: pngImage, capturedAt: "2026-12-21T10:00:00.000Z", contentHash: hash };
    const result = await process_capture(session, { ...payload, events: [second, nextDay] }, new Date("2026-12-22T00:00:00.000Z"));
    expect(result).toMatchObject({ status: "synced_with_issues", events: [{ errorCode: "order" }, { errorCode: "expired" }] });
  });

  it("registra la inspección posterior de trabajos calientes y cierra", async () => {
    const { payload, permitId } = await create_approved("trabajos-calientes");
    const event = { eventId: crypto.randomUUID(), type: "post_inspection" as const, result: "yes" as const, capturedAt: "2026-12-20T11:00:00.000Z" };
    expect(await process_capture(session, { ...payload, events: [event] }, now)).toMatchObject({ status: "synced" });
    expect((await get_repositories().permits.get_by_id(permitId))?.status).toBe("closed");
  });

  it("registra lecturas y respeta el límite y la evaluación médica en movimientos de confinados", async () => {
    const { payload, permitId } = await create_approved("espacios-confinados");
    const reading = { eventId: crypto.randomUUID(), type: "reading" as const, values: { o2: 20.9, co: 0, h2s: 0, lel: 0 }, capturedAt: "2026-12-20T10:00:00.000Z" };
    const entry = { eventId: crypto.randomUUID(), type: "movement" as const, position: 1, kind: "entry" as const, capturedAt: "2026-12-20T10:05:00.000Z" };
    const result = await process_capture(session, { ...payload, events: [reading, entry] }, now);
    // La evaluación médica del ejecutante se hace en línea: sin ella la entrada se rechaza.
    expect(result).toMatchObject({ status: "synced_with_issues", events: [{ result: "aplicado" }, { result: "rechazado", errorCode: "unfit" }] });
    const permit = await get_repositories().permits.get_by_id(permitId);
    expect(permit?.fields.reading2At).toBe("2026-12-20T10:00:00.000Z");

    const repositories = get_repositories();
    if (permit) await repositories.permits.save({ ...permit, fields: { ...permit.fields, medical1: "fit" } });
    const retry = { ...entry, eventId: crypto.randomUUID() };
    expect(await process_capture(session, { ...payload, events: [retry] }, now)).toMatchObject({ status: "synced" });
    expect((await repositories.permits.get_by_id(permitId))?.fields.entry1At).toBe("2026-12-20T10:05:00.000Z");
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

describe("order_capture_events", () => {
  it("aplica primero las firmas de participantes y ejecutantes aunque el responsable haya firmado antes", () => {
    const sign = (key: string, capturedAt: string) => ({ eventId: crypto.randomUUID(), type: "sign" as const, key, image: pngImage, capturedAt, contentHash: "h" });
    const events = [
      sign("executor", "2026-12-20T09:10:00.000Z"),
      sign("participant_2", "2026-12-20T09:30:00.000Z"),
      sign("participant_1", "2026-12-20T09:20:00.000Z"),
      sign("executor_participant_1", "2026-12-20T09:40:00.000Z"),
    ];
    const keys = order_capture_events(events).map((event) => (event.type === "sign" ? event.key : ""));
    expect(keys).toEqual(["participant_1", "participant_2", "executor_participant_1", "executor"]);
    // La hora de captura de cada firma no se modifica.
    expect(order_capture_events(events).find((event) => event.type === "sign" && event.key === "executor")?.capturedAt).toBe("2026-12-20T09:10:00.000Z");
  });
});
