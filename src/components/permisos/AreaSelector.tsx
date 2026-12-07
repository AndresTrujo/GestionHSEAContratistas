"use client";

import { useState } from "react";
import { useTranslations } from "use-intl";
import { inputClass, labelClass } from "@/components/administracion/estilos";

interface AreaOption {
  id: number;
  name: string;
}

interface AreaSelectorProps {
  departments: AreaOption[];
  subdepartments: (AreaOption & { departmentId: number })[];
  initialDepartmentId?: number | null;
  initialSubdepartmentId?: number | null;
}

/** Departamento (obligatorio) y subdepartamento (opcional, de ese departamento). */
export function AreaSelector({ departments, subdepartments, initialDepartmentId = null, initialSubdepartmentId = null }: AreaSelectorProps) {
  const t = useTranslations("permits.area");
  const [departmentId, set_department_id] = useState(initialDepartmentId === null ? "" : String(initialDepartmentId));
  const options = subdepartments.filter((item) => String(item.departmentId) === departmentId);

  return (
    <>
      <div>
        <label htmlFor="departmentId" className={labelClass}>{t("department")}</label>
        <select
          id="departmentId"
          name="departmentId"
          required
          value={departmentId}
          onChange={(event) => set_department_id(event.target.value)}
          className={inputClass}
        >
          <option value="">{t("choose")}</option>
          {departments.map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="subdepartmentId" className={labelClass}>{t("subdepartment")}</label>
        <select id="subdepartmentId" name="subdepartmentId" defaultValue={initialSubdepartmentId === null ? "" : String(initialSubdepartmentId)} disabled={options.length === 0} className={`${inputClass} disabled:bg-neutral-light/20`} key={departmentId}>
          <option value="">{t("wholeDepartment")}</option>
          {options.map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </select>
      </div>
    </>
  );
}
