import type { WorkPermit } from "@/domain/permisos";
import { get_repositories } from "@/lib/data/proveedor_datos";

/** Firmas que, si el permiso lo solicitó un proveedor, solo puede hacer un colaborador de ese proveedor. */
const providerOnlySignatureKeys: string[] = ["executor"];

/** ¿El permiso lo solicitó un usuario de proveedor? */
export function is_requested_by_provider(permit: WorkPermit): boolean {
  return typeof permit.requestedByProviderUserId === "number";
}

/** ¿Esta firma está reservada a un colaborador del proveedor que solicitó el permiso? */
export function is_provider_only_signature(permit: WorkPermit, key: string): boolean {
  return providerOnlySignatureKeys.includes(key) && is_requested_by_provider(permit);
}

/** Nombre del proveedor que solicitó el permiso (o del proveedor asociado, si no se puede resolver). */
export async function get_requester_provider_name(permit: WorkPermit): Promise<string | null> {
  const repositories = get_repositories();
  const requesterUser = typeof permit.requestedByProviderUserId === "number"
    ? await repositories.providerUsers.get_user(permit.requestedByProviderUserId)
    : null;
  const providerId = requesterUser?.providerId ?? (permit.providerId ? Number(permit.providerId) : null);
  if (providerId === null || !Number.isInteger(providerId)) return null;
  const provider = await repositories.providers.get_provider(providerId);
  return provider?.name ?? null;
}

export function get_provider_only_message(providerName: string | null): string {
  return `Este permiso lo solicitó un proveedor: solo un colaborador de ${providerName ?? "el proveedor"} tiene permitido firmar este campo.`;
}
