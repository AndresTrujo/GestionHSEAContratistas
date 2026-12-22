import { PermitListView } from "@/components/permisos/PermitListView";
import { get_jsa_signature_stage, get_jsa_steps, get_risk_level, jsaSlug } from "@/config/jsa";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { filter_permits_for_actor, require_permit_actor } from "@/lib/permisos/actor";
import { get_translator } from "@/lib/idioma/idioma";
import { apply_permit_filters, get_permit_query, parse_permit_filters, type PermitListPageProps } from "@/lib/permisos/busqueda";

export default async function JsaListPage({ searchParams }: PermitListPageProps) {
  const filters = parse_permit_filters(await searchParams);
  const t = await get_translator();
  const permitType = find_permit_type(jsaSlug);
  const actor = await require_permit_actor();
  const repositories = get_repositories();
  const [typePermits, departments] = await Promise.all([
    repositories.permits.list_by_type(jsaSlug, get_permit_query(filters)),
    repositories.organization.list_departments(),
  ]);
  const allPermits = filter_permits_for_actor(actor, typePermits).sort((first, second) =>
    second.createdAt.localeCompare(first.createdAt),
  );
  const permits = apply_permit_filters(allPermits, filters);
  const departmentNames = new Map(departments.map((department) => [department.id, department.name]));

  return (
    <PermitListView
      slug={jsaSlug}
      breadcrumbLabel={t("jsa.breadcrumb")}
      title={t("jsa.title")}
      formCode={permitType?.formCode}
      newLabel={t("jsa.newLabel")}
      filters={filters}
      permits={permits}
      emptyText={t("jsa.empty")}
      showClosed={false}
      areaOptions={departments.filter((department) => department.active).map((department) => ({ id: department.id, name: department.name }))}
      columns={[
        { header: t("jsa.columns.date"), render: (permit) => String(permit.fields.date) },
        { header: t("jsa.columns.job"), render: (permit) => String(permit.fields.jobName) },
        { header: t("jsa.columns.requester"), render: (permit) => String(permit.fields.company ?? "") || "—" },
        {
          header: t("jsa.columns.department"),
          render: (permit) => (permit.area ? departmentNames.get(permit.area.departmentId) : undefined) ?? t("permits.notSpecified"),
        },
        { header: t("jsa.columns.location"), render: (permit) => String(permit.fields.location) },
        {
          header: t("jsa.columns.maxRisk"),
          render: (permit) => {
            const maxRisk = Math.max(...get_jsa_steps(permit).map((step) => step.risk));
            const level = get_risk_level(maxRisk);
            return (
              <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${level.className}`}>
                {maxRisk} · {t(`jsa.riskLevels.${level.key}.label`)}
              </span>
            );
          },
        },
        {
          header: t("jsa.columns.stage"),
          render: (permit) => {
            if (permit.status === "rejected") return "—";
            const stage = get_jsa_signature_stage(permit);
            if (!stage) {
              return (
                <span className="inline-block whitespace-nowrap rounded bg-brand-green/15 px-2 py-0.5 text-xs font-bold text-brand-green">
                  {t("jsa.stages.complete")}
                </span>
              );
            }
            return (
              <span className="inline-block whitespace-nowrap rounded bg-brand-cyan/20 px-2 py-0.5 text-xs font-bold text-brand-navy">
                {t(`jsa.stages.${stage.key}`)}
                {stage.detail ? ` · ${stage.detail}` : ""}
              </span>
            );
          },
        },
      ]}
    />
  );
}
