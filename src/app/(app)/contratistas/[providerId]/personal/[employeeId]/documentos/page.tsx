import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminForm } from "@/components/administracion/AdminForm";
import { cardClass, inputClass, labelClass, primaryButtonClass } from "@/components/administracion/estilos";
import { DocumentPanel, type DocumentHistory } from "@/components/contratistas/DocumentPanel";
import { SemaphoreBadge } from "@/components/contratistas/SemaphoreBadge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { DisclosureCard } from "@/components/ui/DisclosureCard";
import { find_document_type, workTypes } from "@/config/documentos_contratista";
import type { RequirementStatus } from "@/domain/contratistas";
import {
  deactivate_provider_employee_action,
  delete_employee_photo_action,
  reactivate_provider_employee_action,
  set_work_types_action,
  upload_employee_photo_action,
} from "@/lib/contratistas/acciones";
import { format_list, get_document_type_label } from "@/lib/contratistas/textos";
import { can_manage_provider, require_provider_access } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_locale, get_translator } from "@/lib/idioma/idioma";

const requirementChipStyle: Record<RequirementStatus, string> = {
  FALTANTE: "bg-red-50 text-red-800 ring-red-300",
  EN_REVISION: "bg-yellow-50 text-yellow-900 ring-yellow-400",
  APROBADO: "bg-green-50 text-green-900 ring-brand-green",
  RECHAZADO: "bg-red-50 text-red-800 ring-red-300",
  REVOCADO: "bg-red-50 text-red-800 ring-red-300",
  VENCIDO: "bg-red-50 text-red-800 ring-red-300",
};

function get_initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

interface EmployeeDocumentsPageProps {
  params: Promise<{ providerId: string; employeeId: string }>;
}

export default async function EmployeeDocumentsPage({ params }: EmployeeDocumentsPageProps) {
  const { providerId: rawProviderId, employeeId: rawEmployeeId } = await params;
  const providerId = Number(rawProviderId);
  const employeeId = Number(rawEmployeeId);
  if (!Number.isSafeInteger(providerId) || !Number.isSafeInteger(employeeId)) notFound();
  const session = await require_provider_access(providerId, employeeId);
  const t = await get_translator();
  const locale = await get_locale();

  const repositories = get_repositories();
  const employee = await repositories.providerEmployees.get_employee(employeeId);
  // El colaborador debe pertenecer al proveedor de la URL (evita ver personal de otro proveedor).
  if (!employee || employee.providerId !== providerId) notFound();

  const fullName = [employee.firstName, employee.middleName, employee.paternalSurname, employee.maternalSurname]
    .filter(Boolean)
    .join(" ");
  const subject = { kind: "EMPLEADO_PROVEEDOR", providerEmployeeId: employeeId } as const;
  const semaphore = await repositories.providerEmployees.get_semaphore(employeeId);
  const allRequirements = semaphore?.requirements ?? [];
  // Los documentos del proveedor (p. ej. comprobante de pago del IMSS) los sube la empresa: aquí solo se informa su estado.
  const requirements = allRequirements.filter((item) => find_document_type(item.documentTypeCode)?.appliesTo === "EMPLEADO_PROVEEDOR");
  const providerRequirements = allRequirements.filter((item) => find_document_type(item.documentTypeCode)?.appliesTo === "PROVEEDOR");
  const approvedCount = allRequirements.filter((item) => item.status === "APROBADO").length;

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

  const photo = await repositories.providerEmployees.get_current_photo(employeeId);
  const canGenerateAccess = semaphore?.semaphore === "VERDE" && photo !== null;
  const canManage = can_manage_provider(session, providerId);
  // Revertir una baja es solo de HSEA (empleado TFS con `contratistas:gestionar`), no del proveedor.
  const canReactivate = session.kind === "EMPLEADO" && session.permissions.includes("contratistas:gestionar");
  // El propio colaborador (cuenta de proveedor no administradora vinculada a su registro) puede subir su foto.
  const isOwnRecord = session.kind === "USUARIO_PROVEEDOR" && session.providerEmployeeId === employeeId;
  const pagePath = `/contratistas/${providerId}/personal/${employeeId}/documentos`;
  const accessPath = `/contratistas/${providerId}/personal/${employeeId}/acceso`;
  const missingForAccess = [
    semaphore?.semaphore === "VERDE" ? null : t("contractors.employee.missingGreen"),
    photo ? null : t("contractors.employee.missingPhoto"),
  ].filter((item): item is string => item !== null);

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          ...(session.kind === "EMPLEADO" ? [{ label: t("modules.contratistas.title"), href: "/contratistas" }] : []),
          ...(canManage || session.kind === "EMPLEADO"
            ? [{ label: t("contractors.common.staff"), href: `/contratistas/${providerId}/personal` }]
            : []),
          { label: fullName },
        ]}
      />

      <header className={`${cardClass} flex flex-wrap items-center gap-5`}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- la foto sale de una ruta protegida con sesión
          <img src={`/api/colaboradores/${employeeId}/foto`} alt={t("contractors.common.photoOf", { name: fullName })} className="h-32 w-24 rounded-lg border border-neutral-light object-cover" />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-32 w-24 items-center justify-center rounded-lg bg-brand-navy font-display text-4xl text-brand-cyan"
          >
            {get_initials(fullName)}
          </div>
        )}
        <div className="min-w-64 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <SemaphoreBadge semaphore={semaphore?.semaphore ?? null} />
            {!employee.active && (
              <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-800 ring-1 ring-inset ring-red-300">
                {t("contractors.common.deactivated")}
              </span>
            )}
          </div>
          <h1 className="text-4xl uppercase leading-tight">{fullName}</h1>
          <p className="text-neutral-dark">{employee.jobTitle}</p>
          {employee.active && allRequirements.length > 0 && (
            <div className="mt-3 max-w-md">
              <div className="mb-1 flex justify-between text-xs font-bold text-neutral-dark">
                <span>{t("contractors.common.approvedRequirements")}</span>
                <span>{t("contractors.common.approvedOf", { approved: approvedCount, total: allRequirements.length })}</span>
              </div>
              <div
                role="progressbar"
                aria-label={t("contractors.common.approvedRequirements")}
                aria-valuemin={0}
                aria-valuemax={allRequirements.length}
                aria-valuenow={approvedCount}
                className="h-2.5 overflow-hidden rounded-full bg-neutral-light/50"
              >
                <div className="h-full rounded-full bg-brand-green" style={{ width: `${(approvedCount / allRequirements.length) * 100}%` }} />
              </div>
            </div>
          )}
        </div>
        {employee.active && canGenerateAccess && (
          <Link href={accessPath} className={primaryButtonClass}>
            {t("contractors.employee.generateQr")}
          </Link>
        )}
      </header>

      {employee.active && (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
          <div>
            {providerRequirements.length > 0 && (
              <div className="mb-6 rounded-xl border border-neutral-light bg-white p-4 shadow-sm">
                <p className="mb-2 text-sm font-bold">{t("contractors.employee.providerDocs")}</p>
                <ul className="flex flex-wrap gap-2">
                  {providerRequirements.map((item) => (
                    <li
                      key={item.documentTypeCode}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${requirementChipStyle[item.status]}`}
                    >
                      {get_document_type_label(t, item.documentTypeCode)}: {t(`contractors.requirementStatusInline.${item.status}`)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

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

          <aside className="space-y-6">
            <section className={`${cardClass} mb-0`}>
              <h2 className="mb-1 text-xl uppercase">{t("contractors.employee.photoAndAccess")}</h2>
              <p className="mb-3 text-sm text-neutral-dark">
                {canGenerateAccess
                  ? t("contractors.employee.accessReady")
                  : t("contractors.employee.accessMissing", { missing: format_list(missingForAccess, locale) })}
              </p>
              <Link href={accessPath} className="mb-3 inline-block text-sm font-bold text-brand-navy underline">
                {canGenerateAccess ? t("contractors.employee.generateQr") : t("contractors.employee.viewAccess")}
              </Link>
              {(canManage || isOwnRecord) && (
                <>
                  <AdminForm action={upload_employee_photo_action} submitLabel={photo ? t("contractors.employee.changePhoto") : t("contractors.employee.uploadPhoto")}>
                    <input type="hidden" name="employeeId" value={employeeId} />
                    <input type="hidden" name="returnPath" value={pagePath} />
                    <label htmlFor="photo-file" className={labelClass}>{t("contractors.employee.photoFile")}</label>
                    <input id="photo-file" name="file" type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" required className={inputClass} />
                  </AdminForm>
                  {photo && canManage && (
                    <details className="mt-3">
                      <summary className="cursor-pointer text-xs font-bold text-red-700 underline">{t("contractors.employee.deletePhoto")}</summary>
                      <AdminForm
                        action={delete_employee_photo_action}
                        submitLabel={t("contractors.employee.deletePhoto")}
                        variant="danger"
                        className="mt-2 space-y-2"
                      >
                        <input type="hidden" name="employeeId" value={employeeId} />
                        <input type="hidden" name="returnPath" value={pagePath} />
                        <input name="reason" placeholder={t("contractors.common.reasonRequired")} required className={inputClass} />
                      </AdminForm>
                    </details>
                  )}
                </>
              )}
            </section>

            {canManage && (
              <section className={`${cardClass} mb-0`}>
                <h2 className="mb-1 text-xl uppercase">{t("contractors.employee.workTypesTitle")}</h2>
                <AdminForm action={set_work_types_action} submitLabel={t("contractors.employee.saveWorkTypes")}>
                  <input type="hidden" name="providerId" value={providerId} />
                  <input type="hidden" name="employeeId" value={employeeId} />
                  <div className="space-y-2 text-sm">
                    {workTypes.map((type) => (
                      <label key={type.code} className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 sm:min-h-10">
                        <input type="checkbox" name="workTypes" value={type.code} defaultChecked={employee.workTypes.includes(type.code)} />
                        {t(`contractors.workTypes.${type.code}`)}
                      </label>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-neutral-dark">{t("contractors.employee.workTypesHint")}</p>
                </AdminForm>
              </section>
            )}

            {canManage && (
              <DisclosureCard title={t("contractors.common.deactivate")} description={t("contractors.employee.deactivateDescription")}>
                <AdminForm action={deactivate_provider_employee_action} submitLabel={t("contractors.common.deactivate")} variant="danger">
                  <input type="hidden" name="providerId" value={providerId} />
                  <input type="hidden" name="employeeId" value={employeeId} />
                  <input name="reason" placeholder={t("contractors.common.reasonRequired")} required className={inputClass} />
                </AdminForm>
              </DisclosureCard>
            )}
          </aside>
        </div>
      )}

      {!employee.active && canReactivate && (
        <DisclosureCard
          title={t("contractors.employee.reactivate")}
          description={
            employee.terminationDate
              ? t("contractors.employee.reactivateDescriptionDated", { date: employee.terminationDate })
              : t("contractors.employee.reactivateDescription")
          }
        >
          <AdminForm action={reactivate_provider_employee_action} submitLabel={t("contractors.employee.reactivateSubmit")}>
            <input type="hidden" name="providerId" value={providerId} />
            <input type="hidden" name="employeeId" value={employeeId} />
            <input name="reason" placeholder={t("contractors.common.reasonRequired")} required className={inputClass} />
          </AdminForm>
        </DisclosureCard>
      )}
    </>
  );
}
