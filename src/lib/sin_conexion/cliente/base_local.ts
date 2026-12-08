import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { CaptureEntry } from "../entradas";
import type { OfflinePackage } from "../tipos";
import type { OfflineCapture } from "./estados";

/**
 * IndexedDB `hsea-offline` (solo navegador). Todo se guarda por número de empleado (D7): cerrar sesión no borra
 * nada y otro usuario del mismo dispositivo no ve lo ajeno.
 */
export const offlineDbName = "hsea-offline";

export interface StoredPackage {
  employeeNumber: string;
  package: OfflinePackage;
  downloadedAt: string;
}

export interface StoredDraft {
  /** `<empleado>:<formato>` */
  key: string;
  employeeNumber: string;
  entries: CaptureEntry[];
  updatedAt: string;
}

export interface SyncLogEntry {
  id?: number;
  clientId: string;
  at: string;
  outcome: string;
  detail: string | null;
}

interface OfflineDbSchema extends DBSchema {
  meta: { key: string; value: { key: string; value: string | number } };
  paquete: { key: string; value: StoredPackage };
  borradores: { key: string; value: StoredDraft };
  bandeja: { key: string; value: OfflineCapture; indexes: { por_empleado: string } };
  bitacora_sync: { key: number; value: SyncLogEntry; indexes: { por_captura: string } };
}

let dbPromise: Promise<IDBPDatabase<OfflineDbSchema>> | null = null;

/** Abre (y crea) la base local. */
export function open_offline_db(name: string = offlineDbName): Promise<IDBPDatabase<OfflineDbSchema>> {
  if (name !== offlineDbName) return create_db(name);
  dbPromise ??= create_db(name);
  return dbPromise;
}

function create_db(name: string): Promise<IDBPDatabase<OfflineDbSchema>> {
  return openDB<OfflineDbSchema>(name, 1, {
    upgrade(db) {
      db.createObjectStore("meta", { keyPath: "key" });
      db.createObjectStore("paquete", { keyPath: "employeeNumber" });
      db.createObjectStore("borradores", { keyPath: "key" });
      const bandeja = db.createObjectStore("bandeja", { keyPath: "clientId" });
      bandeja.createIndex("por_empleado", "employeeNumber");
      const bitacora = db.createObjectStore("bitacora_sync", { keyPath: "id", autoIncrement: true });
      bitacora.createIndex("por_captura", "clientId");
    },
  });
}

/** Avisa a las pantallas abiertas que cambió la bandeja. */
export const inboxChangedEvent = "hsea-bandeja-cambio";

export function notify_inbox_changed(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(inboxChangedEvent));
}

export class OfflineStore {
  constructor(private readonly db: IDBPDatabase<OfflineDbSchema>) {}

  /** UUID del dispositivo, generado una sola vez. */
  async get_device_id(): Promise<string> {
    const stored = await this.db.get("meta", "deviceId");
    if (stored && typeof stored.value === "string") return stored.value;
    const deviceId = crypto.randomUUID();
    await this.db.put("meta", { key: "deviceId", value: deviceId });
    return deviceId;
  }

  /** Empleado dueño del paquete que se usa sin conexión (el último que preparó o actualizó el dispositivo). */
  async get_active_employee(): Promise<string | null> {
    const stored = await this.db.get("meta", "activeEmployee");
    return stored && typeof stored.value === "string" ? stored.value : null;
  }

  async set_active_employee(employeeNumber: string): Promise<void> {
    await this.db.put("meta", { key: "activeEmployee", value: employeeNumber });
  }

  async save_package(offlinePackage: OfflinePackage): Promise<void> {
    await this.db.put("paquete", {
      employeeNumber: offlinePackage.actor.employeeNumber,
      package: offlinePackage,
      downloadedAt: new Date().toISOString(),
    });
  }

  async get_package(employeeNumber: string): Promise<StoredPackage | null> {
    return (await this.db.get("paquete", employeeNumber)) ?? null;
  }

  /** Siguiente número para el folio provisional de este empleado en este dispositivo. */
  async next_sequence(employeeNumber: string): Promise<number> {
    const key = `seq:${employeeNumber}`;
    const stored = await this.db.get("meta", key);
    const next = (typeof stored?.value === "number" ? stored.value : 0) + 1;
    await this.db.put("meta", { key, value: next });
    return next;
  }

  async save_draft(employeeNumber: string, kind: string, entries: CaptureEntry[]): Promise<void> {
    await this.db.put("borradores", { key: `${employeeNumber}:${kind}`, employeeNumber, entries, updatedAt: new Date().toISOString() });
  }

  async get_draft(employeeNumber: string, kind: string): Promise<StoredDraft | null> {
    return (await this.db.get("borradores", `${employeeNumber}:${kind}`)) ?? null;
  }

  async delete_draft(employeeNumber: string, kind: string): Promise<void> {
    await this.db.delete("borradores", `${employeeNumber}:${kind}`);
  }

  async put_capture(capture: OfflineCapture): Promise<void> {
    await this.db.put("bandeja", capture);
    notify_inbox_changed();
  }

  async get_capture(clientId: string): Promise<OfflineCapture | null> {
    return (await this.db.get("bandeja", clientId)) ?? null;
  }

  /** Solo las capturas del empleado dado. */
  async list_captures(employeeNumber: string): Promise<OfflineCapture[]> {
    const captures = await this.db.getAllFromIndex("bandeja", "por_empleado", employeeNumber);
    return captures.sort((first, second) => second.capturedAt.localeCompare(first.capturedAt));
  }

  async delete_capture(clientId: string): Promise<void> {
    await this.db.delete("bandeja", clientId);
    notify_inbox_changed();
  }

  async log_sync(entry: Omit<SyncLogEntry, "id">): Promise<void> {
    await this.db.add("bitacora_sync", entry);
  }

  async list_sync_log(clientId: string): Promise<SyncLogEntry[]> {
    return this.db.getAllFromIndex("bitacora_sync", "por_captura", clientId);
  }
}

/** Almacén de la base local del navegador. */
export async function get_offline_store(name: string = offlineDbName): Promise<OfflineStore> {
  return new OfflineStore(await open_offline_db(name));
}
