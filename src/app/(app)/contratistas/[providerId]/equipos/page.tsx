import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForm } from "@/components/administracion/AdminForm";
import {
  cardClass,
  inputClass,
  labelClass,
  secondaryButtonClass,
  tableClass,
  tdClass,
  thClass,
} from "@/components/administracion/estilos";
import { SemaphoreBadge } from "@/components/contratistas/SemaphoreBadge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { DisclosureCard } from "@/components/ui/DisclosureCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { equipmentCategories, equipmentTypes } from "@/config/tipos_equipo";
import type { Semaphore } from "@/domain/contratistas";
import { add_equipment_action } from "@/lib/contratistas/acciones";
import { get_equipment_type_label } from "@/lib/contratistas/textos";
import { can_manage_provider, require_provider_access } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_translator } from "@/lib/idioma/idioma";

interface ProviderEquipmentPageProps {
  params: Promise<{ providerId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const semaphoreFilters: Semaphore[] = ["VERDE", "AMARILLO", "ROJO"];

const summaryStyle: Record<"TODOS" | Semaphore, { accent: string }> = {
  TODOS: { accent: "border-t-brand-navy" },
  VERDE: { accent: "border-t-brand-green" },
  AMARILLO: { accent: "border-t-yellow-400" },
  ROJO: { accent: "border-t-red-600" },
};

export default async function ProviderEquipmentPage({ params, searchParams }: ProviderEquipmentPageProps) {
  const { providerId: rawProviderId } = await params;
  const providerId = Number(rawProviderId);
  if (!Number.isSafeInteger(providerId)) notFound();
  const session = await require_provider_access(providerId);
  const t = await get_translator();

  const query = await searchParams;
  const rawFilter = Array.isArray(query.semaforo) ? query.semaforo[0] : query.semaforo;
  const semaphoreFilter = semaphoreFilters.find((item) => item === rawFilter) ?? null;

  const repositories = get_repositories();
  const provider = await repositories.providers.get_provider(providerId);
  if (!provider) notFound();

  const [equipment, semaphores] = await Promise.all([
    repositories.equipment.list_equipment(providerId),
    repositories.equipment.list_semaphores(providerId),
  ]);
  const semaphoreByEquipment = new Map(
    semaphores.flatMap((state) => (state.subject.kind === "EQUIPO" ? [[state.subject.equipmentId, state] as const] : [])),
  );
  const canManage = can_manage_provider(session, providerId);

  const rows = equipment.map((item) => ({
    item,
    semaphore: semaphoreByEquipment.get(item.id)?.semaphore ?? null,
    pending: semaphoreByEquipment.get(item.id)?.requirements.filter((requirement) => requirement.status !== "APROBADO").length ?? 0,
    details: [item.brand, item.model, item.description].filter(Boolean).join(" · "),
    identification: [
      item.serialNumber && t("contractors.equipment.serial", { value: item.serialNumber }),
      item.plates && t("contractors.equipment.plates", { value: item.plates }),
    ]
      .filter(Boolean)
      .join(" · "),
  }));
  const counts: Record<"TODOS" | Semaphore, number> = {
    TODOS: rows.length,
    VERDE: rows.filter((row) => row.semaphore === "VERDE").length,
    AMARILLO: rows.filter((row) => row.semaphore === "AMARILLO").length,
    ROJO: rows.filter((row) => row.semaphore === "ROJO").length,
  };
  const visibleRows = rows.filter((row) => semaphoreFilter === null || row.semaphore === semaphoreFilter);
  const basePath = `/contratistas/${providerId}/equipos`;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          ...(session.kind === "EMPLEADO" ? [{ label: t("modules.contratistas.title"), href: "/contratistas" }] : []),
          { label: provider.name },
          { label: t("contractors.common.equipment") },
        ]}
      />
      <PageHeader
        title={t("contractors.common.equipment")}
        subtitle={provider.name}
        actions={
          <Link href={`/contratistas/${providerId}/personal`} className={secondaryButtonClass}>
            {t("contractors.common.viewStaff")}
          </Link>
        }
      />
      <p className="mb-6 max-w-3xl text-sm text-neutral-dark">{t("contractors.equipment.intro")}</p>

      <section aria-labelledby="titulo-equipos" className="mb-6">
        <h2 id="titulo-equipos" className="sr-only">
          {t("contractors.equipment.listHeading")}
        </h2>

        <ul className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(["TODOS", ...semaphoreFilters] as const).map((key) => {
            const filter = key === "TODOS" ? null : key;
            const active = semaphoreFilter === filter;
            return (
              <li key={key}>
                <Link
                  href={filter ? `${basePath}?semaforo=${filter}` : basePath}
                  aria-current={active ? "true" : undefined}
                  className={`block rounded-xl border border-t-4 bg-white p-4 shadow-sm transition hover:shadow-md ${summaryStyle[key].accent} ${
                    active ? "border-brand-navy ring-2 ring-brand-navy" : "border-neutral-light"
                  }`}
                >
                  <span className="block text-3xl font-bold text-brand-navy">{counts[key]}</span>
                  <span className="text-sm text-neutral-dark">
                    {key === "TODOS" ? t("contractors.common.all") : t(`contractors.semaphore.labels.${key}`)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        {visibleRows.length === 0 ? (
          <p className={`${cardClass} text-sm text-neutral-dark`}>
            {equipment.length === 0 ? t("contractors.equipment.empty") : t("contractors.equipment.noMatch")}
          </p>
        ) : (
          <>
            {/* Celulares: una tarjeta por equipo. */}
            <ul className="space-y-3 md:hidden">
              {visibleRows.map(({ item, semaphore, pending, details, identification }) => (
                <li key={item.id} className="rounded-xl border border-neutral-light bg-white p-4 shadow-sm">
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold">{get_equipment_type_label(t, item.equipmentType)}</p>
                      {details && <p className="text-sm text-neutral-dark">{details}</p>}
                    </div>
                    {item.active ? (
                      <SemaphoreBadge semaphore={semaphore} />
                    ) : (
                      <span className="text-xs text-red-700">{t("contractors.equipment.inactiveShort")}</span>
                    )}
                  </div>
                  <p className="mb-3 text-xs text-neutral-dark">
                    {identification || t("contractors.equipment.noIdentification")} ·{" "}
                    {pending === 0 ? t("contractors.common.documentsUpToDate") : t("contractors.common.pendingCount", { count: pending })}
                  </p>
                  <Link href={`${basePath}/${item.id}/documentos`} className={`${secondaryButtonClass} w-full`}>
                    {t("contractors.common.openRecord")}
                  </Link>
                </li>
              ))}
            </ul>

            {/* Pantallas medianas y grandes: tabla. */}
            <div className="hidden overflow-x-auto rounded-xl border border-neutral-light bg-white shadow-sm md:block">
              <table className={tableClass}>
                <caption className="sr-only">{t("contractors.equipment.caption")}</caption>
                <thead>
                  <tr>
                    <th scope="col" className={thClass}>{t("contractors.equipment.colEquipment")}</th>
                    <th scope="col" className={thClass}>{t("contractors.common.identification")}</th>
                    <th scope="col" className={thClass}>{t("contractors.common.semaphore")}</th>
                    <th scope="col" className={thClass}>{t("contractors.common.documents")}</th>
                    <th scope="col" className={thClass}><span className="sr-only">{t("contractors.common.actions")}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map(({ item, semaphore, pending, details, identification }) => (
                    <tr key={item.id} className="hover:bg-neutral-light/10">
                      <td className={tdClass}>
                        <span className="font-bold">{get_equipment_type_label(t, item.equipmentType)}</span>
                        {details && <span className="block text-xs text-neutral-dark">{details}</span>}
                      </td>
                      <td className={tdClass}>{identification || <span className="text-neutral-dark">—</span>}</td>
                      <td className={tdClass}>
                        {item.active ? (
                          <SemaphoreBadge semaphore={semaphore} />
                        ) : (
                          <span className="text-xs text-red-700">{t("contractors.equipment.inactiveShort")}</span>
                        )}
                      </td>
                      <td className={tdClass}>
                        {pending === 0 ? (
                          <span className="font-bold text-brand-green">{t("contractors.common.upToDate")}</span>
                        ) : (
                          <span>{t("contractors.common.pendingCount", { count: pending })}</span>
                        )}
                      </td>
                      <td className={`${tdClass} text-right`}>
                        <Link href={`${basePath}/${item.id}/documentos`} className={secondaryButtonClass}>
                          {t("contractors.common.openRecord")}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {canManage && (
        <DisclosureCard title={t("contractors.equipment.addTitle")} description={t("contractors.equipment.addDescription")}>
          <AdminForm action={add_equipment_action} submitLabel={t("contractors.equipment.addSubmit")} className="space-y-5">
            <input type="hidden" name="providerId" value={providerId} />
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t("contractors.equipment.legendEquipment")}</legend>
              <div>
                <label htmlFor="equipmentType" className={labelClass}>{t("contractors.equipment.type")}</label>
                <select id="equipmentType" name="equipmentType" required defaultValue="" className={inputClass}>
                  <option value="" disabled>{t("contractors.equipment.chooseType")}</option>
                  {equipmentCategories.map((category) => (
                    <optgroup key={category.code} label={t(`contractors.equipmentCategories.${category.code}`)}>
                      {equipmentTypes
                        .filter((type) => type.category === category.code)
                        .map((type) => (
                          <option key={type.code} value={type.code}>{t(`contractors.equipmentTypes.${type.code}`)}</option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="description" className={labelClass}>{t("contractors.equipment.description")}</label>
                <input id="description" name="description" className={inputClass} />
              </div>
              <div>
                <label htmlFor="brand" className={labelClass}>{t("contractors.equipment.brand")}</label>
                <input id="brand" name="brand" className={inputClass} />
              </div>
              <div>
                <label htmlFor="model" className={labelClass}>{t("contractors.equipment.model")}</label>
                <input id="model" name="model" className={inputClass} />
              </div>
            </fieldset>
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t("contractors.common.identification")}</legend>
              <div>
                <label htmlFor="serialNumber" className={labelClass}>{t("contractors.equipment.serialNumber")}</label>
                <input id="serialNumber" name="serialNumber" className={inputClass} />
              </div>
              <div>
                <label htmlFor="plates" className={labelClass}>{t("contractors.equipment.platesLabel")}</label>
                <input id="plates" name="plates" className={inputClass} />
              </div>
            </fieldset>
          </AdminForm>
        </DisclosureCard>
      )}
    </>
  );
}
