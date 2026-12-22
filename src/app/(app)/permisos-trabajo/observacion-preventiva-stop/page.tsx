import { PermitListView } from "@/components/permisos/PermitListView";
import { damageClasses, stopSlug } from "@/config/observacion_stop";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { filter_permits_for_actor, require_permit_actor } from "@/lib/permisos/actor";
import { get_translator } from "@/lib/idioma/idioma";
import { apply_permit_filters, get_permit_query, parse_permit_filters, type PermitListPageProps } from "@/lib/permisos/busqueda";

export default async function StopObservationsPage({ searchParams }: PermitListPageProps) {
  const filters = parse_permit_filters(await searchParams);
  const t = await get_translator();
  const permitType = find_permit_type(stopSlug);
  const actor = await require_permit_actor();
  const allPermits = filter_permits_for_actor(actor, await get_repositories().permits.list_by_type(stopSlug, get_permit_query(filters))).sort(
    (first, second) => second.createdAt.localeCompare(first.createdAt),
  );
  const permits = apply_permit_filters(allPermits, filters);

  return (
    <PermitListView
      slug={stopSlug}
      breadcrumbLabel={t("stop.breadcrumb")}
      title={t("stop.listTitle")}
      formCode={permitType?.formCode}
      newLabel={t("stop.newLabel")}
      filters={filters}
      permits={permits}
      emptyText={t("stop.empty")}
      columns={[
        { header: t("stop.columns.date"), render: (permit) => String(permit.fields.date) },
        { header: t("stop.columns.location"), render: (permit) => String(permit.fields.location) },
        { header: t("stop.columns.observer"), render: (permit) => String(permit.fields.observerName) },
        {
          header: t("stop.columns.class"),
          render: (permit) => {
            const damage = damageClasses.find((item) => item.value === permit.fields.damageClass);
            return (
              damage && (
                <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${damage.className}`}>
                  {damage.value} · {t(`stop.damage.${damage.value}.level`)}
                </span>
              )
            );
          },
        },
      ]}
    />
  );
}
