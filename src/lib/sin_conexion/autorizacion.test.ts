import { describe, expect, it } from "vitest";
import type { OfflineDevice } from "@/domain/sin_conexion";
import { check_offline_grant, create_offline_grant, verify_offline_grant } from "./autorizacion";

const device: OfflineDevice = {
  id: "dev-1",
  employeeNumber: "100",
  platform: "Android",
  preparedAt: "2026-12-01T10:00:00.000Z",
  lastRefreshedAt: "2026-12-01T10:00:00.000Z",
  revokedAt: null,
  revokedBy: null,
};

const grant = create_offline_grant({ employeeNumber: "100", deviceId: "dev-1", issuedAt: "2026-12-01T10:00:00.000Z" });

describe("autorización offline", () => {
  it("firma y verifica el token", () => {
    expect(verify_offline_grant(grant)).toEqual({ employeeNumber: "100", deviceId: "dev-1", issuedAt: "2026-12-01T10:00:00.000Z" });
  });

  it("rechaza un token alterado", () => {
    const [body, signature] = grant.split(".");
    const forged = Buffer.from(JSON.stringify({ employeeNumber: "200", deviceId: "dev-1", issuedAt: "x" })).toString("base64url");
    expect(verify_offline_grant(`${forged}.${signature}`)).toBeNull();
    expect(verify_offline_grant(`${body}.abc`)).toBeNull();
    expect(verify_offline_grant("sin-formato")).toBeNull();
  });

  it("acepta una captura de un dispositivo vigente, sin límite de tiempo", () => {
    const result = check_offline_grant({ grant, sessionEmployeeNumber: "100", capturedAt: "2027-03-01T10:00:00.000Z", device });
    expect(result).toEqual({ ok: true, deviceId: "dev-1" });
  });

  it("rechaza si la sesión es de otro empleado", () => {
    expect(check_offline_grant({ grant, sessionEmployeeNumber: "200", capturedAt: "2026-12-02T00:00:00.000Z", device })).toEqual({
      ok: false,
      errorCode: "grant_employee",
    });
  });

  it("rechaza un dispositivo desconocido o de otro empleado", () => {
    expect(check_offline_grant({ grant, sessionEmployeeNumber: "100", capturedAt: "2026-12-02T00:00:00.000Z", device: null }).ok).toBe(false);
    expect(
      check_offline_grant({ grant, sessionEmployeeNumber: "100", capturedAt: "2026-12-02T00:00:00.000Z", device: { ...device, employeeNumber: "300" } }),
    ).toEqual({ ok: false, errorCode: "device_unknown" });
  });

  it("dispositivo revocado: rechaza lo capturado después y acepta lo anterior", () => {
    const revoked = { ...device, revokedAt: "2026-12-10T12:00:00.000Z", revokedBy: "900" };
    expect(check_offline_grant({ grant, sessionEmployeeNumber: "100", capturedAt: "2026-12-10T12:00:01.000Z", device: revoked })).toEqual({
      ok: false,
      errorCode: "device_revoked",
    });
    expect(check_offline_grant({ grant, sessionEmployeeNumber: "100", capturedAt: "2026-12-09T08:00:00.000Z", device: revoked })).toEqual({
      ok: true,
      deviceId: "dev-1",
    });
  });
});
