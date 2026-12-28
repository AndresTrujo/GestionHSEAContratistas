"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { inputClass, labelClass } from "@/components/administracion/estilos";

/** Identificación del colaborador: CURP y NSS o, si es personal extranjero, su pasaporte. */
export function EmployeeIdentityFields() {
  const t = useTranslations("contractors.staff");
  const [foreign, set_foreign] = useState(false);
  const checkboxRef = useRef<HTMLInputElement>(null);

  // AdminForm limpia el formulario tras un alta correcta: la casilla se desmarca sin disparar onChange.
  useEffect(() => {
    const form = checkboxRef.current?.form;
    if (!form) return;
    const handle_reset = () => set_foreign(false);
    form.addEventListener("reset", handle_reset);
    return () => form.removeEventListener("reset", handle_reset);
  }, []);

  return (
    <>
      <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2 sm:min-h-10">
        <input ref={checkboxRef} type="checkbox" onChange={(event) => set_foreign(event.target.checked)} />
        {t("foreign")}
      </label>
      {foreign ? (
        <div>
          <label htmlFor="passport" className={labelClass}>{t("passport")}</label>
          <input id="passport" name="passport" required maxLength={15} autoComplete="off" className={`${inputClass} uppercase`} />
        </div>
      ) : (
        <>
          <div>
            <label htmlFor="curp" className={labelClass}>{t("curp")}</label>
            <input id="curp" name="curp" required maxLength={18} className={`${inputClass} uppercase`} />
          </div>
          <div>
            <label htmlFor="nss" className={labelClass}>{t("nss")}</label>
            <input id="nss" name="nss" required inputMode="numeric" maxLength={11} className={inputClass} />
          </div>
        </>
      )}
    </>
  );
}
