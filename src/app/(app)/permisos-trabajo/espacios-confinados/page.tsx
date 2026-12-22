import { render_signature_status } from "@/components/permisos/EstatusFirmas";
import { PermitListView } from "@/components/permisos/PermitListView";
import { confinedApprovalSignatures, confinedSlug } from "@/config/espacios_confinados";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { filter_permits_for_actor, require_permit_actor } from "@/lib/permisos/actor";
import { get_translator } from "@/lib/idioma/idioma";
import { apply_permit_filters, get_permit_query, parse_permit_filters, type PermitListPageProps } from "@/lib/permisos/busqueda";

export default async function ConfinedPermitsPage({ searchParams }: PermitListPageProps) {
  const filters = parse_permit_filters(await searchParams);
  const t = await get_translator();
  const permitType = find_permit_type(confinedSlug);
  const actor = await require_permit_actor();
  const allPermits = filter_permits_for_actor(actor, await get_repositories().permits.list_by_type(confinedSlug, get_permit_query(filters))).sort(
    (first, second) => second.createdAt.localeCompare(first.createdAt),
  );
  const permits = apply_permit_filters(allPermits, filters);

  return (
    <PermitListView
      slug={confinedSlug}
      breadcrumbLabel={t("confined.breadcrumb")}
      title={t("confined.listTitle")}
      formCode={permitType?.formCode}
      newLabel={t("confined.newLabel")}
      filters={filters}
      permits={permits}
      columns={[
        { header: t("confined.columns.date"), render: (permit) => String(permit.fields.date) },
        { header: t("confined.columns.space"), render: (permit) => `${String(permit.fields.spaceNumber)} · ${String(permit.fields.location)}` },
        { header: t("confined.columns.type"), render: (permit) => t("confined.riskTypeValue", { type: String(permit.fields.riskType) }) },
        { header: t("confined.columns.company"), render: (permit) => String(permit.fields.company) },
        { header: t("permits.list.signatures"), render: (permit) => render_signature_status(permit, confinedApprovalSignatures, (key) => t(`confined.signatures.${key}`), t("permits.list.signaturesComplete")) },
      ]}
    />
  );
}
