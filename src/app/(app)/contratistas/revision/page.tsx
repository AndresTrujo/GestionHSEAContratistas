import { AdminForm } from "@/components/administracion/AdminForm";
import { cardClass, inputClass, labelClass } from "@/components/administracion/estilos";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import type { DocumentSubject } from "@/domain/contratistas";
import { review_document_action } from "@/lib/contratistas/acciones";
import { get_document_type_label, get_equipment_type_label } from "@/lib/contratistas/textos";
import { format_date } from "@/lib/administracion/etiquetas";
import { require_employee_session } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_translator } from "@/lib/idioma/idioma";

function subject_key(subject: DocumentSubject): string {
  if (subject.kind === "EQUIPO") return `E${subject.equipmentId}`;
  if (subject.kind === "PROVEEDOR") return `V${subject.providerId}`;
  return `P${subject.providerEmployeeId}`;
}

export default async function DocumentReviewPage() {
  const session = await require_employee_session();
  const t = await get_translator();
  const repositories = get_repositories();
  const pending = await repositories.documents.list_pending_reviews(session.employeeNumber);

  // Nombres del proveedor y de la persona o equipo dueño de cada documento, con pocas consultas: los proveedores
  // y los colaboradores en una sola cada uno, y los equipos una vez por proveedor que tenga equipos pendientes.
  const providerIds = [...new Set(pending.map((item) => item.providerId))];
  const uniqueSubjects = [...new Map(pending.map((item) => [subject_key(item.document.subject), item])).values()];
  const employeeIds = uniqueSubjects.flatMap((item) =>
    item.document.subject.kind === "EMPLEADO_PROVEEDOR" ? [item.document.subject.providerEmployeeId] : [],
  );
  const equipmentProviderIds = [
    ...new Set(uniqueSubjects.filter((item) => item.document.subject.kind === "EQUIPO").map((item) => item.providerId)),
  ];
  const [allProviders, employees, equipmentLists] = await Promise.all([
    providerIds.length > 0 ? repositories.providers.list_providers() : Promise.resolve([]),
    repositories.providerEmployees.get_employees_by_ids(employeeIds),
    Promise.all(equipmentProviderIds.map((providerId) => repositories.equipment.list_equipment(providerId, { includeInactive: true }))),
  ]);
  const providerNames = new Map<number, string>(allProviders.map((provider) => [provider.id, provider.name]));
  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));
  const equipmentById = new Map(equipmentLists.flat().map((equipment) => [equipment.id, equipment]));
  const subjectNames = new Map<string, string>(
    uniqueSubjects.map((item) => {
      const subject = item.document.subject;
      const key = subject_key(subject);
      if (subject.kind === "PROVEEDOR") return [key, t("contractors.review.providerDocument")] as const;
      if (subject.kind === "EMPLEADO_PROVEEDOR") {
        const employee = employeeById.get(subject.providerEmployeeId);
        const name = employee
          ? [employee.firstName, employee.middleName, employee.paternalSurname, employee.maternalSurname].filter(Boolean).join(" ")
          : key;
        return [key, name] as const;
      }
      const equipment = equipmentById.get(subject.equipmentId);
      return [
        key,
        equipment ? t("contractors.review.equipmentSubject", { type: get_equipment_type_label(t, equipment.equipmentType) }) : key,
      ] as const;
    }),
  );

  // Pendientes agrupados por proveedor (alfabético) para revisar de corrido los de una misma empresa.
  const groups = providerIds
    .map((providerId) => ({
      providerId,
      name: providerNames.get(providerId) ?? t("contractors.common.providerFallback", { id: providerId }),
      items: pending.filter((item) => item.providerId === providerId),
    }))
    .sort((first, second) => first.name.localeCompare(second.name, "es"));

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("modules.contratistas.title"), href: "/contratistas" },
          { label: t("contractors.common.reviewDocuments") },
        ]}
      />
      <PageHeader
        title={t("contractors.common.reviewDocuments")}
        subtitle={
          pending.length === 0
            ? t("contractors.review.none")
            : t("contractors.review.subtitle", { documents: pending.length, providers: groups.length })
        }
      />
      <p className="mb-6 max-w-3xl text-sm text-neutral-dark">{t("contractors.review.intro")}</p>

      {pending.length === 0 ? (
        <div className={`${cardClass} flex flex-col items-center gap-2 py-10 text-center`}>
          <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-green-50 text-2xl text-brand-green">✓</span>
          <p className="text-lg font-bold">{t("contractors.review.allClear")}</p>
          <p className="text-sm text-neutral-dark">{t("contractors.review.noneDetail")}</p>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map((group) => (
            <section key={group.providerId} aria-labelledby={`proveedor-${group.providerId}`}>
              <h2 id={`proveedor-${group.providerId}`} className="mb-3 flex items-center gap-2 text-2xl uppercase">
                {group.name}
                <span className="rounded-full bg-brand-navy px-2.5 py-0.5 font-sans text-xs font-bold normal-case text-white">
                  {group.items.length}
                </span>
              </h2>
              <div className="space-y-4">
                {group.items.map((item) => {
                  const key = subject_key(item.document.subject);
                  return (
                    <article key={item.version.id} className="rounded-xl border border-neutral-light bg-white p-5 shadow-sm">
                      <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-xl leading-tight">{get_document_type_label(t, item.document.documentTypeCode)}</h3>
                          <p className="font-bold text-brand-navy">{subjectNames.get(key)}</p>
                        </div>
                        {item.version.storagePath !== null ? (
                          <a
                            href={`/api/documentos/${item.version.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-11 items-center rounded-lg border border-brand-navy px-4 text-sm font-bold text-brand-navy hover:bg-neutral-light/40 sm:min-h-10"
                          >
                            {t("contractors.review.openFile")}
                            <span className="sr-only">{t("contractors.review.openFileSr", { fileName: item.version.fileName })}</span>
                          </a>
                        ) : (
                          <span className="text-sm text-neutral-dark">{t("contractors.review.fileUnavailable")}</span>
                        )}
                      </header>

                      <ul className="mb-4 flex flex-wrap gap-2 text-xs">
                        <li className="rounded-full bg-neutral-light/40 px-2.5 py-0.5">
                          {t("contractors.review.version", { number: item.version.versionNumber })}
                        </li>
                        <li className="rounded-full bg-neutral-light/40 px-2.5 py-0.5">
                          {t("contractors.review.uploadedOn", { date: format_date(item.version.uploadedAt) })}
                        </li>
                        {item.version.issueDate && (
                          <li className="rounded-full bg-neutral-light/40 px-2.5 py-0.5">
                            {t("contractors.review.issued", { date: format_date(item.version.issueDate) })}
                          </li>
                        )}
                        {item.version.expiryDate && (
                          <li className="rounded-full bg-neutral-light/40 px-2.5 py-0.5">
                            {t("contractors.review.expires", { date: format_date(item.version.expiryDate) })}
                          </li>
                        )}
                      </ul>

                      <div className="grid gap-4 border-t border-neutral-light pt-4 sm:grid-cols-2">
                        <AdminForm action={review_document_action} submitLabel={t("contractors.documents.approve")}>
                          <input type="hidden" name="versionId" value={item.version.id} />
                          <input type="hidden" name="result" value="APROBADO" />
                          <label htmlFor={`note-${item.version.id}`} className={labelClass}>{t("contractors.documents.commentOptional")}</label>
                          <input id={`note-${item.version.id}`} name="reason" className={inputClass} />
                        </AdminForm>
                        <AdminForm action={review_document_action} submitLabel={t("contractors.documents.reject")} variant="danger">
                          <input type="hidden" name="versionId" value={item.version.id} />
                          <input type="hidden" name="result" value="RECHAZADO" />
                          <label htmlFor={`reject-${item.version.id}`} className={labelClass}>{t("contractors.documents.rejectReason")}</label>
                          <input id={`reject-${item.version.id}`} name="reason" required className={inputClass} />
                        </AdminForm>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
