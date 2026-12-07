import { notFound } from "next/navigation";
import { AdminForm } from "@/components/administracion/AdminForm";
import { cardClass, inputClass } from "@/components/administracion/estilos";
import { DocumentPanel, type DocumentHistory } from "@/components/contratistas/DocumentPanel";
import { SemaphoreBadge } from "@/components/contratistas/SemaphoreBadge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { DisclosureCard } from "@/components/ui/DisclosureCard";
import { deactivate_equipment_action } from "@/lib/contratistas/acciones";
import { get_equipment_type_label } from "@/lib/contratistas/textos";
import { can_manage_provider, require_provider_access } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_translator } from "@/lib/idioma/idioma";

interface EquipmentDocumentsPageProps {
  params: Promise<{ providerId: string; equipmentId: string }>;
}

export default async function EquipmentDocumentsPage({ params }: EquipmentDocumentsPageProps) {
  const { providerId: rawProviderId, equipmentId: rawEquipmentId } = await params;
  const providerId = Number(rawProviderId);
  const equipmentId = Number(rawEquipmentId);
  if (!Number.isSafeInteger(providerId) || !Number.isSafeInteger(equipmentId)) notFound();
  const session = await require_provider_access(providerId);
  const t = await get_translator();

  const repositories = get_repositories();
  const equipmentList = await repositories.equipment.list_equipment(providerId, { includeInactive: true });
  // El equipo debe pertenecer al proveedor de la URL.
  const equipment = equipmentList.find((item) => item.id === equipmentId);
  if (!equipment) notFound();

  const subject = { kind: "EQUIPO", equipmentId } as const;
  const semaphore = await repositories.equipment.get_semaphore(equipmentId);
  const requirements = semaphore?.requirements ?? [];
  const approvedCount = requirements.filter((item) => item.status === "APROBADO").length;

  const history: Record<string, DocumentHistory> = {};
  await Promise.all(
    requirements.flatMap((requirement) =>
      requirement.documentId
        ? [
            (async () => {
              const documentId = requirement.documentId as string;
              const [versions, reviews] = await Promise.all([
                repositories.documents.list_versions(documentId),
                repositories.documents.list_reviews(documentId),
              ]);
              history[documentId] = { versions, reviews };
            })(),
          ]
        : [],
    ),
  );

  const canManage = can_manage_provider(session, providerId);
  const pagePath = `/contratistas/${providerId}/equipos/${equipmentId}/documentos`;
  const details = [equipment.brand, equipment.model, equipment.description].filter(Boolean).join(" · ");
  const identification = [
    equipment.serialNumber && t("contractors.equipment.serial", { value: equipment.serialNumber }),
    equipment.plates && t("contractors.equipment.plates", { value: equipment.plates }),
  ]
    .filter(Boolean)
    .join(" · ");
  const typeLabel = get_equipment_type_label(t, equipment.equipmentType);

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          ...(session.kind === "EMPLEADO" ? [{ label: t("modules.contratistas.title"), href: "/contratistas" }] : []),
          { label: t("contractors.common.equipment"), href: `/contratistas/${providerId}/equipos` },
          { label: typeLabel },
        ]}
      />

      <header className={`${cardClass} flex flex-wrap items-center gap-5`}>
        <div className="min-w-64 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <SemaphoreBadge semaphore={semaphore?.semaphore ?? null} />
            {!equipment.active && (
              <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-800 ring-1 ring-inset ring-red-300">
                {t("contractors.common.deactivated")}
              </span>
            )}
          </div>
          <h1 className="text-4xl uppercase leading-tight">{typeLabel}</h1>
          {details && <p className="text-neutral-dark">{details}</p>}
          {identification && <p className="text-sm text-neutral-dark">{identification}</p>}
          {equipment.active && requirements.length > 0 && (
            <div className="mt-3 max-w-md">
              <div className="mb-1 flex justify-between text-xs font-bold text-neutral-dark">
                <span>{t("contractors.common.approvedRequirements")}</span>
                <span>{t("contractors.common.approvedOf", { approved: approvedCount, total: requirements.length })}</span>
              </div>
              <div
                role="progressbar"
                aria-label={t("contractors.common.approvedRequirements")}
                aria-valuemin={0}
                aria-valuemax={requirements.length}
                aria-valuenow={approvedCount}
                className="h-2.5 overflow-hidden rounded-full bg-neutral-light/50"
              >
                <div className="h-full rounded-full bg-brand-green" style={{ width: `${(approvedCount / requirements.length) * 100}%` }} />
              </div>
            </div>
          )}
        </div>
      </header>

      {equipment.active && (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
          <div>
            <h2 className="mb-3 text-2xl uppercase">{t("contractors.common.documentation")}</h2>
            <DocumentPanel
              subject={subject}
              requirements={requirements}
              history={history}
              canUpload={canManage}
              canDeleteFile={canManage}
              canRevoke={session.kind === "EMPLEADO" && canManage}
              reviewerPermissions={session.kind === "EMPLEADO" ? session.permissions : []}
              returnPath={pagePath}
            />
          </div>

          {canManage && (
            <aside>
              <DisclosureCard title={t("contractors.common.deactivate")} description={t("contractors.equipment.deactivateDescription")}>
                <AdminForm action={deactivate_equipment_action} submitLabel={t("contractors.common.deactivate")} variant="danger">
                  <input type="hidden" name="providerId" value={providerId} />
                  <input type="hidden" name="equipmentId" value={equipmentId} />
                  <input name="reason" placeholder={t("contractors.common.reasonRequired")} required className={inputClass} />
                </AdminForm>
              </DisclosureCard>
            </aside>
          )}
        </div>
      )}
    </>
  );
}
