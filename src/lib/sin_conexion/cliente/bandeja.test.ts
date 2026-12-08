import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { get_offline_store } from "./base_local";
import {
  add_capture_event,
  add_sign_event,
  apply_sync_outcome,
  create_capture,
  release_capture,
  get_purgeable,
  get_upload_queue,
  make_provisional_folio,
  resubmit_rejected,
  type OfflineCapture,
} from "./estados";
import { sync_inbox, type FetchLike } from "./sincronizar";

function make_capture(clientId: string, employeeNumber: string, capturedAt: string): OfflineCapture {
  return create_capture({
    clientId,
    permitTypeSlug: "analisis-seguridad-jsa",
    employeeNumber,
    deviceId: "d1d1d1d1-0000-0000-0000-000000000000",
    capturedAt,
    provisionalFolio: make_provisional_folio("JSA", "d1d1d1d1-0000", 1),
    dataVersion: "v1",
    entries: [["jobName", "Trabajo"]],
    offlineGrant: "grant",
  });
}

const now = "2026-12-20T10:00:00.000Z";

describe("máquina de estados de la bandeja", () => {
  it("el folio provisional lleva 4 caracteres del dispositivo", () => {
    expect(make_provisional_folio("JSA", "d1d1d1d1-0000", 7)).toBe("JSA-OFF-D1D1-007");
  });

  it("una captura sincronizada guarda folio definitivo y eventos", () => {
    const capture = make_capture("c1", "100", "2026-12-01T00:00:00.000Z");
    const done = apply_sync_outcome(
      capture,
      { kind: "response", response: { status: "synced", permitId: "p1", folio: "JSA-2026-0001", syncedAt: now, events: [] } },
      now,
    );
    expect(done.status).toBe("sincronizado");
    expect(done.result?.folio).toBe("JSA-2026-0001");
  });

  it("con eventos fallidos queda con observaciones; un rechazo queda editable", () => {
    const capture = make_capture("c1", "100", "2026-12-01T00:00:00.000Z");
    const issues = apply_sync_outcome(
      capture,
      { kind: "response", response: { status: "synced_with_issues", permitId: "p1", folio: "F", syncedAt: now, events: [{ eventId: "e1", result: "rechazado", errorCode: "x" }] } },
      now,
    );
    expect(issues.status).toBe("con_observaciones");

    const rejected = apply_sync_outcome(capture, { kind: "response", response: { status: "rejected", errorCode: "certifications" } }, now);
    expect(rejected.status).toBe("rechazado");
    expect(rejected.lastError).toBe("certifications");
    const fixed = resubmit_rejected(rejected, [["jobName", "Corregido"]]);
    expect(fixed.status).toBe("pendiente");
    expect(fixed.lastError).toBeNull();
    expect(() => resubmit_rejected(capture, [])).toThrow();
  });

  it("red, 5xx y sesión vencida dejan la captura pendiente", () => {
    const sending = { ...make_capture("c1", "100", "2026-12-01T00:00:00.000Z"), status: "enviando" as const, attempts: 1 };
    expect(apply_sync_outcome(sending, { kind: "network" }, now)).toMatchObject({ status: "pendiente", lastError: "network" });
    expect(apply_sync_outcome(sending, { kind: "http", status: 503 }, now)).toMatchObject({ status: "pendiente", lastError: "server_error" });
    expect(apply_sync_outcome(sending, { kind: "http", status: 401 }, now)).toMatchObject({ status: "pendiente", lastError: "session_required", attempts: 0 });
  });

  it("la cola va en orden de captura y solo se depuran sincronizadas con más de 30 días", () => {
    const first = make_capture("a", "100", "2026-12-01T00:00:00.000Z");
    const second = make_capture("b", "100", "2026-12-03T00:00:00.000Z");
    const third = make_capture("c", "100", "2026-12-02T00:00:00.000Z");
    expect(get_upload_queue([second, third, first]).map((item) => item.clientId)).toEqual(["a", "c", "b"]);

    const oldSynced = { ...first, status: "sincronizado" as const, result: { permitId: "p", folio: "F", syncedAt: "2026-10-01T00:00:00.000Z", events: [] } };
    const recentSynced = { ...second, status: "sincronizado" as const, result: { permitId: "p", folio: "F", syncedAt: "2026-12-15T00:00:00.000Z", events: [] } };
    expect(get_purgeable([oldSynced, recentSynced, third], now).map((item) => item.clientId)).toEqual(["a"]);
  });
});

describe("firmas de una captura", () => {
  it("no sube mientras se firma, reemplaza la firma del mismo apartado y no firma lo ya subido", () => {
    const held = { ...make_capture("c1", "100", "2026-12-01T00:00:00.000Z"), hold: true };
    expect(get_upload_queue([held])).toEqual([]);
    const event = { eventId: "e1", type: "sign" as const, key: "executor", image: "data:image/png;base64,AA", capturedAt: now, contentHash: "h" };
    const signed = add_sign_event(add_sign_event(held, event), { ...event, eventId: "e2" });
    expect(signed.events.map((item) => item.eventId)).toEqual(["e2"]);
    expect(get_upload_queue([release_capture(signed)])).toHaveLength(1);
    expect(() => add_sign_event({ ...held, status: "sincronizado" }, event)).toThrow();
  });
});

describe("eventos de operación", () => {
  it("una captura ya subida vuelve a la cola al agregarle un evento, y no admite eventos si fue rechazada", () => {
    const base = make_capture("c1", "100", "2026-12-01T00:00:00.000Z");
    const synced = { ...base, status: "sincronizado" as const, result: { permitId: "p", folio: "F", syncedAt: now, events: [] } };
    const event = { eventId: "e1", type: "close" as const, capturedAt: now };
    const updated = add_capture_event(synced, event);
    expect(updated.status).toBe("pendiente");
    expect(updated.result?.folio).toBe("F");
    expect(get_upload_queue([updated])).toHaveLength(1);
    expect(() => add_capture_event({ ...base, status: "rechazado" }, event)).toThrow();
  });
});

describe("base local y sincronización", () => {
  it("cada empleado ve solo su bandeja y el paquete persiste", async () => {
    const store = await get_offline_store("test-bandeja");
    await store.put_capture(make_capture("c1", "100", "2026-12-01T00:00:00.000Z"));
    await store.put_capture(make_capture("c2", "200", "2026-12-01T00:00:00.000Z"));
    expect((await store.list_captures("100")).map((item) => item.clientId)).toEqual(["c1"]);
    expect((await store.list_captures("200")).map((item) => item.clientId)).toEqual(["c2"]);
    expect(await store.next_sequence("100")).toBe(1);
    expect(await store.next_sequence("100")).toBe(2);
    expect(await store.get_device_id()).toBe(await store.get_device_id());
  });

  it("sube en orden, no duplica y se detiene sin red sin perder nada", async () => {
    const store = await get_offline_store("test-sync");
    await store.put_capture(make_capture("c2", "100", "2026-12-02T00:00:00.000Z"));
    await store.put_capture(make_capture("c1", "100", "2026-12-01T00:00:00.000Z"));

    const sent: string[] = [];
    const ok: FetchLike = async (_url, init) => {
      const body = JSON.parse(String(init.body)) as { clientId: string };
      sent.push(body.clientId);
      return Response.json({ status: "synced", permitId: `p-${body.clientId}`, folio: `F-${body.clientId}`, syncedAt: now, events: [] });
    };
    const summary = await sync_inbox(store, "100", { fetch_impl: ok, now: () => new Date(now) });
    expect(sent).toEqual(["c1", "c2"]);
    expect(summary).toMatchObject({ attempted: 2, synced: 2, pending: 0 });

    // Un segundo ciclo no vuelve a subir lo sincronizado.
    await sync_inbox(store, "100", { fetch_impl: ok, now: () => new Date(now) });
    expect(sent).toEqual(["c1", "c2"]);
  });

  it("sin red deja todo pendiente y con 401 pide iniciar sesión", async () => {
    const store = await get_offline_store("test-offline");
    await store.put_capture(make_capture("c1", "100", "2026-12-01T00:00:00.000Z"));
    await store.put_capture(make_capture("c2", "100", "2026-12-02T00:00:00.000Z"));

    const down: FetchLike = async () => {
      throw new TypeError("network");
    };
    const first = await sync_inbox(store, "100", { fetch_impl: down, now: () => new Date(now) });
    expect(first).toMatchObject({ attempted: 1, synced: 0, pending: 2 });
    expect((await store.list_captures("100")).every((item) => item.status === "pendiente")).toBe(true);

    const expired: FetchLike = async () => new Response("{}", { status: 401 });
    const second = await sync_inbox(store, "100", { fetch_impl: expired, now: () => new Date(now) });
    expect(second.sessionRequired).toBe(true);
    expect((await store.list_captures("100")).every((item) => item.status === "pendiente")).toBe(true);
  });
});
