import { render_signature_status } from "@/components/permisos/EstatusFirmas";
import { PermitListView } from "@/components/permisos/PermitListView";
import { heightsApprovalSignatures, heightsSlug } from "@/config/trabajos_alturas";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { filter_permits_for_actor, require_permit_actor } from "@/lib/permisos/actor";
import { get_translator } from "@/lib/idioma/idioma";
import { apply_permit_filters, get_permit_query, parse_permit_filters, type PermitListPageProps } from "@/lib/permisos/busqueda";

export default async function HeightsPermitsPage({ searchParams }: PermitListPageProps) {
  const filters = parse_permit_filters(await searchParams);
  const t = await get_translator();
  const permitType = find_permit_type(heightsSlug);
  const actor = await require_permit_actor();
  const allPermits = filter_permits_for_actor(actor, await get_repositories().permits.list_by_type(heightsSlug, get_permit_query(filters))).sort(
    (first, second) => second.createdAt.localeCompare(first.createdAt),
  );
  const permits = apply_permit_filters(allPermits, filters);

  return (
    <PermitListView
      slug={heightsSlug}
      breadcrumbLabel={t("heights.breadcrumb")}
      title={t("heights.listTitle")}
      formCode={permitType?.formCode}
      newLabel={t("heights.newLabel")}
      filters={filters}
      permits={permits}
      columns={[
        { header: t("heights.columns.date"), render: (permit) => String(permit.fields.date) },
        { header: t("heights.columns.workArea"), render: (permit) => String(permit.fields.workArea) },
        { header: t("heights.columns.department"), render: (permit) => String(permit.fields.department) },
        { header: t("permits.list.signatures"), render: (permit) => render_signature_status(permit, heightsApprovalSignatures, (key) => t(`heights.approvals.${key}`), t("permits.list.signaturesComplete")) },
      ]}
    />
  );
}
