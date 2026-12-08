import { describe, expect, it } from "vitest";
import {
  create_offline_device_repository,
  create_offline_event_repository,
  create_offline_package_repository,
  create_offline_store,
} from "./repos_sin_conexion_memoria";

describe("dispositivos sin conexión (memoria)", () => {
  it("registra, actualiza y revoca sin cambiar la primera revocación", async () => {
    const devices = create_offline_device_repository(create_offline_store());
    const created = await devices.register({ deviceId: "d1", employeeNumber: "100", platform: "Android" });
    expect(created.revokedAt).toBeNull();

    await devices.register({ deviceId: "d1", employeeNumber: "100", platform: "Android 15" });
    expect((await devices.get("d1"))?.platform).toBe("Android 15");

    const first = await devices.revoke("d1", "900");
    const second = await devices.revoke("d1", "901");
    expect(first?.revokedBy).toBe("900");
    expect(second?.revokedBy).toBe("900");
    expect(second?.revokedAt).toBe(first?.revokedAt);
    expect(await devices.revoke("nope", "900")).toBeNull();
  });

  it("no permite que otro empleado tome un dispositivo ya registrado", async () => {
    const devices = create_offline_device_repository(create_offline_store());
    await devices.register({ deviceId: "d1", employeeNumber: "100", platform: "iOS" });
    await expect(devices.register({ deviceId: "d1", employeeNumber: "200", platform: "iOS" })).rejects.toThrow();
  });
});

describe("bitácoras sin conexión (memoria)", () => {
  it("guarda entregas de paquete y eventos por permiso", async () => {
    const store = create_offline_store();
    const packages = create_offline_package_repository(store);
    const events = create_offline_event_repository(store);

    await packages.append({ deviceId: "d1", employeeNumber: "100", issuedAt: "2026-12-08T10:00:00.000Z", dataVersion: "v1" });
    expect(await packages.list_by_device("d1")).toHaveLength(1);

    await events.append({
      clientEventId: "e1",
      permitId: "p1",
      permitClientId: "c1",
      type: "sign",
      key: "executor",
      deviceId: "d1",
      capturedAt: "2026-12-08T10:00:00.000Z",
      appliedAt: "2026-12-09T10:00:00.000Z",
      result: "aplicado",
      errorCode: null,
    });
    expect((await events.find_by_client_event_id("e1"))?.result).toBe("aplicado");
    expect(await events.find_by_client_event_id("e2")).toBeNull();
    expect(await events.list_by_permit_client_id("c1")).toHaveLength(1);
  });
});
