import type { OfflineDevice, OfflineEventRecord, OfflinePackageRecord } from "@/domain/sin_conexion";
import type {
  OfflineDeviceRepository,
  OfflineEventRepository,
  OfflinePackageRepository,
} from "../repositorios";

export interface OfflineStore {
  devices: OfflineDevice[];
  packages: OfflinePackageRecord[];
  events: OfflineEventRecord[];
}

export function create_offline_store(): OfflineStore {
  return { devices: [], packages: [], events: [] };
}

export function create_offline_device_repository(store: OfflineStore): OfflineDeviceRepository {
  return {
    async get(deviceId) {
      return store.devices.find((device) => device.id === deviceId) ?? null;
    },
    async list_by_employee(employeeNumber) {
      return store.devices.filter((device) => device.employeeNumber === employeeNumber);
    },
    async list_all() {
      return [...store.devices].reverse();
    },
    async register(input) {
      const now = new Date().toISOString();
      const existing = store.devices.find((device) => device.id === input.deviceId);
      if (existing) {
        if (existing.employeeNumber !== input.employeeNumber) {
          throw new Error("El dispositivo ya está registrado a nombre de otro empleado");
        }
        existing.platform = input.platform;
        existing.lastRefreshedAt = now;
        return existing;
      }
      const device: OfflineDevice = {
        id: input.deviceId,
        employeeNumber: input.employeeNumber,
        platform: input.platform,
        preparedAt: now,
        lastRefreshedAt: now,
        revokedAt: null,
        revokedBy: null,
      };
      store.devices.push(device);
      return device;
    },
    async touch(deviceId) {
      const device = store.devices.find((item) => item.id === deviceId);
      if (device) device.lastRefreshedAt = new Date().toISOString();
    },
    async revoke(deviceId, revokedBy) {
      const device = store.devices.find((item) => item.id === deviceId);
      if (!device) return null;
      if (!device.revokedAt) {
        device.revokedAt = new Date().toISOString();
        device.revokedBy = revokedBy;
      }
      return device;
    },
  };
}

export function create_offline_package_repository(store: OfflineStore): OfflinePackageRepository {
  return {
    async append(record) {
      store.packages.push({ ...record });
    },
    async list_by_device(deviceId) {
      return store.packages.filter((record) => record.deviceId === deviceId);
    },
  };
}

export function create_offline_event_repository(store: OfflineStore): OfflineEventRepository {
  return {
    async find_by_client_event_id(clientEventId) {
      return store.events.find((event) => event.clientEventId === clientEventId) ?? null;
    },
    async append(record) {
      const saved = { ...record };
      store.events.push(saved);
      return saved;
    },
    async list_by_permit_client_id(permitClientId) {
      return store.events.filter((event) => event.permitClientId === permitClientId);
    },
  };
}
