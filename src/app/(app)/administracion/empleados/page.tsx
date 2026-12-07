import { AdminForm } from "@/components/administracion/AdminForm";
import { cardClass, inputClass, labelClass } from "@/components/administracion/estilos";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { create_tfs_employee_action } from "@/lib/administracion/acciones";
import { require_employee_permission } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_translator } from "@/lib/idioma/idioma";

export default async function TfsEmployeesPage() {
  await require_employee_permission("organizacion:administrar");
  const t = await get_translator();
  const repositories = get_repositories();
  const [departments, subdepartments] = await Promise.all([
    repositories.organization.list_departments(),
    repositories.organization.list_subdepartments(),
  ]);

  return (
    <>
      <Breadcrumbs items={[
        { label: t("nav.home"), href: "/inicio" },
        { label: t("admin.title"), href: "/administracion" },
        { label: t("admin.employees.breadcrumb") },
      ]} />
      <PageHeader
        title={t("admin.employees.title")}
        subtitle={t("admin.employees.subtitle")}
      />
      <section className={cardClass}>
        <h2 className="mb-1 text-xl uppercase">{t("admin.employees.newTitle")}</h2>
        <p className="mb-4 text-sm text-neutral-dark">
          {t("admin.employees.newDescription")}
        </p>
        <AdminForm action={create_tfs_employee_action} submitLabel={t("admin.employees.submit")} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="employeeNumber" className={labelClass}>{t("admin.employees.employeeNumber")}</label>
            <input id="employeeNumber" name="employeeNumber" required inputMode="numeric" pattern="[0-9]+" maxLength={10} className={inputClass} />
          </div>
          <div>
            <label htmlFor="firstName" className={labelClass}>{t("admin.employees.firstName")}</label>
            <input id="firstName" name="firstName" required maxLength={300} className={inputClass} />
          </div>
          <div>
            <label htmlFor="middleName" className={labelClass}>{t("admin.employees.middleName")}</label>
            <input id="middleName" name="middleName" maxLength={300} className={inputClass} />
          </div>
          <div>
            <label htmlFor="paternalSurname" className={labelClass}>{t("admin.employees.paternalSurname")}</label>
            <input id="paternalSurname" name="paternalSurname" required maxLength={300} className={inputClass} />
          </div>
          <div>
            <label htmlFor="maternalSurname" className={labelClass}>{t("admin.employees.maternalSurname")}</label>
            <input id="maternalSurname" name="maternalSurname" maxLength={300} className={inputClass} />
          </div>
          <div>
            <label htmlFor="gender" className={labelClass}>{t("admin.employees.gender")}</label>
            <select id="gender" name="gender" defaultValue="" className={inputClass}>
              <option value="">{t("admin.employees.genderUnspecified")}</option>
              <option value="MASCULINO">{t("admin.employees.genderMale")}</option>
              <option value="FEMENINO">{t("admin.employees.genderFemale")}</option>
            </select>
          </div>
          <div>
            <label htmlFor="hireDate" className={labelClass}>{t("admin.employees.hireDate")}</label>
            <input id="hireDate" name="hireDate" type="date" required className={inputClass} />
          </div>
          <div>
            <label htmlFor="jobTitle" className={labelClass}>{t("admin.employees.jobTitle")}</label>
            <input id="jobTitle" name="jobTitle" required maxLength={450} className={inputClass} />
          </div>
          <div>
            <label htmlFor="departmentId" className={labelClass}>{t("admin.employees.department")}</label>
            <select id="departmentId" name="departmentId" required defaultValue="" className={inputClass}>
              <option value="" disabled>{t("admin.employees.chooseDepartment")}</option>
              {departments.filter((item) => item.active).map((department) => (
                <option key={department.id} value={department.id}>{department.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="subdepartmentId" className={labelClass}>{t("admin.employees.subdepartment")}</label>
            <select id="subdepartmentId" name="subdepartmentId" defaultValue="" className={inputClass}>
              <option value="">{t("admin.employees.noSubdepartment")}</option>
              {subdepartments.filter((item) => item.active).map((subdepartment) => (
                <option key={subdepartment.id} value={subdepartment.id}>
                  {subdepartment.name} · {departments.find((department) => department.id === subdepartment.departmentId)?.name}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-neutral-dark">{t("admin.employees.subdepartmentHint")}</p>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="directManagerEmployeeNumber" className={labelClass}>{t("admin.employees.directManager")}</label>
            <input id="directManagerEmployeeNumber" name="directManagerEmployeeNumber" inputMode="numeric" pattern="[0-9]+" className={inputClass} />
          </div>
        </AdminForm>
      </section>
    </>
  );
}
