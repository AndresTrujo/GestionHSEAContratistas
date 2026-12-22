import type { AuditEvent } from "@/domain/auditoria";
import type { WorkPermit } from "@/domain/permisos";
import type { PrivacyAcceptance } from "@/domain/privacidad";
import type { ServerLogEntry } from "@/domain/registro_servidor";
import type { DataRepositories } from "../repositorios";
import { get_permit_date } from "../fecha_permiso";
import { get_date_mx } from "../identidad";
import {
  create_contractor_store,
  type ContractorStore,
} from "./almacen_contratistas";
import {
  create_organization_store,
  type OrganizationStore,
} from "./almacen_organizacion";
import {
  create_contractor_repositories,
  create_provider_signer_lookup,
} from "./repos_contratistas_memoria";
import {
  create_notification_repository,
  create_notification_store,
  type NotificationStore,
} from "./repos_notificaciones_memoria";
import { create_organization_repositories } from "./repos_organizacion_memoria";
import {
  create_offline_device_repository,
  create_offline_event_repository,
  create_offline_package_repository,
  create_offline_store,
  type OfflineStore,
} from "./repos_sin_conexion_memoria";
import { create_privacy_consent_repository } from "./repos_privacidad_memoria";

/**
 * Implementación en memoria con datos dummy, para desarrollar sin BD hosteada.
 * Los datos se pierden al reiniciar el servidor.
 */
interface MemoryStore {
  permits: WorkPermit[];
  auditEvents: AuditEvent[];
  serverLogs: ServerLogEntry[];
  privacyAcceptances: PrivacyAcceptance[];
}

function create_store(): MemoryStore {
  return { permits: [], auditEvents: [], serverLogs: [], privacyAcceptances: [] };
}

// Se guarda en globalThis para sobrevivir al hot reload de `next dev`.
const globalStore = globalThis as typeof globalThis & {
  memoryStore?: MemoryStore;
  organizationStore?: OrganizationStore;
  contractorStore?: ContractorStore;
  notificationStore?: NotificationStore;
  offlineStore?: OfflineStore;
};

export function create_memory_repositories(): DataRepositories {
  const store = (globalStore.memoryStore ??= create_store());
  const organizationStore = (globalStore.organizationStore ??= create_organization_store());
  const contractorStore = (globalStore.contractorStore ??= create_contractor_store());
  const notificationStore = (globalStore.notificationStore ??= create_notification_store());
  const offlineStore = (globalStore.offlineStore ??= create_offline_store());

  function upsert<T extends { id: string }>(list: T[], item: T): T {
    const index = list.findIndex((existing) => existing.id === item.id);
    if (index >= 0) list[index] = item;
    else list.push(item);
    return item;
  }

  const audit: DataRepositories["audit"] = {
    async append_event(event) {
      const saved: AuditEvent = { ...event, id: crypto.randomUUID() };
      store.auditEvents.push(saved);
      return saved;
    },
    async list_events_by_entity(entityType, entityId) {
      return store.auditEvents.filter(
        (event) => event.entityType === entityType && event.entityId === entityId,
      );
    },
    async search_events(filter) {
      return store.auditEvents
        .filter((event) => {
          if (filter.entityType && event.entityType !== filter.entityType) return false;
          if (filter.entityId && event.entityId !== filter.entityId) return false;
          if (filter.actorId && event.actorId !== filter.actorId) return false;
          if (filter.action && event.action !== filter.action) return false;
          const date = get_date_mx(event.occurredAt);
          if (filter.from && date < filter.from) return false;
          if (filter.to && date > filter.to) return false;
          return true;
        })
        .reverse()
        .slice(0, filter.limit);
    },
  };

  const serverLog: DataRepositories["serverLog"] = {
    async append_entry(entry) {
      const saved: ServerLogEntry = { ...entry, id: crypto.randomUUID() };
      store.serverLogs.push(saved);
      return saved;
    },
    async search_entries(filter) {
      return store.serverLogs
        .filter((entry) => {
          if (filter.level && entry.level !== filter.level) return false;
          if (filter.source && entry.source !== filter.source) return false;
          const date = get_date_mx(entry.occurredAt);
          if (filter.from && date < filter.from) return false;
          if (filter.to && date > filter.to) return false;
          return true;
        })
        .reverse()
        .slice(0, filter.limit);
    },
    async count_since(level, sinceIso) {
      return store.serverLogs.filter((entry) => entry.level === level && entry.occurredAt >= sinceIso).length;
    },
  };

  const permits: DataRepositories["permits"] = {
    async list_by_type(permitTypeSlug, filter) {
      return store.permits.filter((permit) => {
        if (permit.permitTypeSlug !== permitTypeSlug || permit.fields.deletedAt) return false;
        if (filter?.departmentId !== undefined && permit.area?.departmentId !== filter.departmentId) return false;
        const date = get_permit_date(permit);
        return !(filter?.from && date < filter.from) && !(filter?.to && date > filter.to);
      });
    },
    async count_by_type(permitTypeSlug) {
      return store.permits.filter((permit) => permit.permitTypeSlug === permitTypeSlug).length;
    },
    async list_active(filter) {
      return store.permits.filter(
        (permit) =>
          filter.permitTypeSlugs.includes(permit.permitTypeSlug) &&
          filter.statuses.includes(permit.status) &&
          (filter.updatedSince === undefined || permit.updatedAt >= filter.updatedSince),
      );
    },
    async get_by_id(id) {
      return store.permits.find((permit) => permit.id === id) ?? null;
    },
    async find_by_client_id(clientId) {
      return store.permits.find((permit) => permit.offline?.clientId === clientId) ?? null;
    },
    async save(permit) {
      return upsert(store.permits, permit);
    },
  };

  // La firma de proveedores consulta a contratistas; contratistas consulta permisos de acceso.
  const organization = create_organization_repositories(
    organizationStore,
    audit,
    create_provider_signer_lookup(contractorStore, permits),
  );
  const contractors = create_contractor_repositories(
    contractorStore,
    audit,
    organization.access,
    organization.employees,
    permits,
  );

  const privacyConsents = create_privacy_consent_repository(store.privacyAcceptances);
  const notifications = create_notification_repository(notificationStore);

  return {
    audit,
    serverLog,
    permits,
    privacyConsents,
    ...organization,
    ...contractors,
    notifications,
    offlineDevices: create_offline_device_repository(offlineStore),
    offlinePackages: create_offline_package_repository(offlineStore),
    offlineEvents: create_offline_event_repository(offlineStore),
  };
}
