import type { ReactNode } from "react";
import { get_required_approvals, is_approval_skipped } from "@/config/tipos_permiso";
import type { WorkPermit } from "@/domain/permisos";

/** Firma de autorización pendiente del permiso (la primera de la secuencia sin firmar); null si ya están todas. */
export function get_pending_approval<T extends { key: string }>(permit: WorkPermit, approvals: readonly T[]): T | null {
  const has_signed = (key: string) => permit.signatures.some((signature) => signature.key === key);
  return (
    get_required_approvals(permit, approvals).find((item) => !is_approval_skipped(permit, item.key) && !has_signed(item.key)) ?? null
  );
}

/**
 * Celda "Firmas" de los listados de permisos: la siguiente firma de autorización pendiente o "Firmas completas".
 * Los textos llegan ya traducidos desde la página.
 */
export function render_signature_status<T extends { key: string }>(
  permit: WorkPermit,
  approvals: readonly T[],
  labelFor: (key: T["key"]) => string,
  completeText: string,
): ReactNode {
  if (permit.status === "rejected") return "—";
  const pending = get_pending_approval(permit, approvals);
  if (!pending) {
    return (
      <span className="inline-block whitespace-nowrap rounded bg-brand-green/15 px-2 py-0.5 text-xs font-bold text-brand-green">
        {completeText}
      </span>
    );
  }
  return (
    <span className="inline-block whitespace-nowrap rounded bg-brand-cyan/20 px-2 py-0.5 text-xs font-bold text-brand-navy">
      {labelFor(pending.key)}
    </span>
  );
}
