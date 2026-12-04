import { PermitListView } from "@/components/permisos/PermitListView";
import { get_jsa_signature_stage, get_jsa_steps, get_risk_level, jsaSlug } from "@/config/jsa";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { filter_permits_for_actor, require_permit_actor } from "@/lib/permisos/actor";
import { apply_permit_filters, parse_permit_filters, type PermitListPageProps } from "@/lib/permisos/busqueda";

export default async function JsaListPage({ searchParams }: PermitListPageProps) {
  const filters = parse_permit_filters(await searchParams);
  const permitType = find_permit_type(jsaSlug);
  const actor = await require_permit_actor();
  const repositories = get_repositories();
  const [typePermits, departments] = await Promise.all([
    repositories.permits.list_by_type(jsaSlug),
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
      breadcrumbLabel="Análisis de seguridad (JSA)"
      title="Análisis de seguridad en el trabajo (JSA)"
      formCode={permitType?.formCode}
      newLabel="Nuevo JSA"
      filters={filters}
      permits={permits}
      emptyText="Aún no hay análisis registrados."
      showClosed={false}
      columns={[
        { header: "Fecha", render: (permit) => String(permit.fields.date) },
        { header: "Trabajo", render: (permit) => String(permit.fields.jobName) },
        { header: "Solicitante", render: (permit) => String(permit.fields.company ?? "") || "—" },
        {
          header: "Depto. del área de trabajo",
          render: (permit) => (permit.area ? departmentNames.get(permit.area.departmentId) : undefined) ?? "No especificado",
        },
        { header: "Ubicación", render: (permit) => String(permit.fields.location) },
        {
          header: "Riesgo máximo",
          render: (permit) => {
            const maxRisk = Math.max(...get_jsa_steps(permit).map((step) => step.risk));
            const level = get_risk_level(maxRisk);
            return (
              <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${level.className}`}>
                {maxRisk} · {level.label}
              </span>
            );
          },
        },
        {
          header: "Etapa de firma",
          render: (permit) => {
            if (permit.status === "rejected") return "—";
            const stage = get_jsa_signature_stage(permit);
            if (!stage) {
              return (
                <span className="inline-block whitespace-nowrap rounded bg-brand-green/15 px-2 py-0.5 text-xs font-bold text-brand-green">
                  Firmas completas
                </span>
              );
            }
            return (
              <span className="inline-block whitespace-nowrap rounded bg-brand-cyan/20 px-2 py-0.5 text-xs font-bold text-brand-navy">
                {stage.label}
                {stage.detail ? ` · ${stage.detail}` : ""}
              </span>
            );
          },
        },
      ]}
    />
  );
}
