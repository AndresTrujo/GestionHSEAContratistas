"use client";

import { useTranslations } from "use-intl";
import type { PermitStatus } from "@/domain/permisos";

/** El texto y un símbolo acompañan al color para no depender solo de él. */
const statusStyles: Record<PermitStatus, { symbol: string; className: string }> = {
  draft: { symbol: "✎", className: "bg-neutral-light/30 text-brand-navy ring-neutral-dark/50" },
  submitted: { symbol: "…", className: "bg-cyan-50 text-brand-navy ring-brand-cyan" },
  approved: { symbol: "✓", className: "bg-green-50 text-green-900 ring-brand-green" },
  rejected: { symbol: "✕", className: "bg-red-50 text-red-800 ring-red-300" },
  closed: { symbol: "■", className: "bg-brand-navy text-white ring-brand-navy" },
};

export function PermitStatusBadge({ status }: { status: PermitStatus }) {
  const t = useTranslations("permitStatus");
  const style = statusStyles[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${style.className}`}>
      <span aria-hidden="true">{style.symbol}</span>
      {t(status)}
    </span>
  );
}
