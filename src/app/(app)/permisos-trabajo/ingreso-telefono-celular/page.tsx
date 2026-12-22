import { PermitListView } from "@/components/permisos/PermitListView";
import { phoneSlug } from "@/config/ingreso_celular";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { filter_permits_for_actor, require_permit_actor } from "@/lib/permisos/actor";
import { get_translator } from "@/lib/idioma/idioma";
import { apply_permit_filters, get_permit_query, parse_permit_filters, type PermitListPageProps } from "@/lib/permisos/busqueda";

export default async function PhonePermitsPage({ searchParams }: PermitListPageProps) {
  const filters = parse_permit_filters(await searchParams);
  const t = await get_translator();
  const permitType = find_permit_type(phoneSlug);
  const actor = await require_permit_actor();
  const allPermits = filter_permits_for_actor(actor, await get_repositories().permits.list_by_type(phoneSlug, get_permit_query(filters))).sort(
    (first, second) => second.createdAt.localeCompare(first.createdAt),
  );
  const permits = apply_permit_filters(allPermits, filters);

  return (
    <PermitListView
      slug={phoneSlug}
      breadcrumbLabel={t("cellPhone.breadcrumb")}
      title={t("cellPhone.listTitle")}
      formCode={permitType?.formCode}
      newLabel={t("cellPhone.newLabel")}
      filters={filters}
      permits={permits}
      emptyText={t("cellPhone.empty")}
      columns={[
        { header: t("cellPhone.columns.date"), render: (permit) => String(permit.fields.date) },
        { header: t("cellPhone.columns.contractor"), render: (permit) => String(permit.fields.contractorName) },
        { header: t("cellPhone.columns.company"), render: (permit) => String(permit.fields.company) },
      ]}
    />
  );
}
