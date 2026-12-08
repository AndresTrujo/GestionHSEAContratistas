import { timingSafeEqual } from "node:crypto";
import type { OfflineDevice } from "@/domain/sin_conexion";
import { sign_for_purpose } from "@/lib/auth/token_sesion";

/**
 * Autorización offline ("grant"): token firmado por el servidor al preparar el dispositivo. No vence (D2): se
 * invalida revocando el dispositivo. Al sincronizar, el servidor comprueba que la captura se hizo en un
 * dispositivo preparado por el mismo empleado de la sesión y no revocado a la fecha de captura.
 */
const grantPurpose = "offline_grant";

export interface OfflineGrantPayload {
  employeeNumber: string;
  deviceId: string;
  /** Emisión (ISO 8601). */
  issuedAt: string;
}

export function create_offline_grant(payload: OfflineGrantPayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign_for_purpose(grantPurpose, body)}`;
}

/** null si la firma no coincide o el formato es inválido. */
export function verify_offline_grant(token: string): OfflineGrantPayload | null {
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = Buffer.from(sign_for_purpose(grantPurpose, body));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<OfflineGrantPayload>;
    const { employeeNumber, deviceId, issuedAt } = payload;
    if (typeof employeeNumber !== "string" || typeof deviceId !== "string" || typeof issuedAt !== "string") return null;
    return { employeeNumber, deviceId, issuedAt };
  } catch {
    return null;
  }
}

export type GrantErrorCode = "grant_invalid" | "grant_employee" | "device_unknown" | "device_revoked";

export type GrantCheck = { ok: true; deviceId: string } | { ok: false; errorCode: GrantErrorCode };

/**
 * Valida el grant de una captura: firma válida, mismo empleado que la sesión, dispositivo registrado y no
 * revocado antes de la hora de captura (las capturas anteriores a la revocación se aceptan).
 */
export function check_offline_grant(input: {
  grant: string;
  sessionEmployeeNumber: string;
  capturedAt: string;
  device: OfflineDevice | null;
}): GrantCheck {
  const payload = verify_offline_grant(input.grant);
  if (!payload) return { ok: false, errorCode: "grant_invalid" };
  if (payload.employeeNumber !== input.sessionEmployeeNumber) return { ok: false, errorCode: "grant_employee" };
  const { device } = input;
  if (!device || device.id !== payload.deviceId || device.employeeNumber !== payload.employeeNumber) {
    return { ok: false, errorCode: "device_unknown" };
  }
  if (device.revokedAt && new Date(input.capturedAt).getTime() >= new Date(device.revokedAt).getTime()) {
    return { ok: false, errorCode: "device_revoked" };
  }
  return { ok: true, deviceId: device.id };
}
