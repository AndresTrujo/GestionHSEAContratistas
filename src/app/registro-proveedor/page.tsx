import Link from "next/link";
import { AdminForm } from "@/components/administracion/AdminForm";
import { inputClass, labelClass } from "@/components/administracion/estilos";
import { ContractorTypeFields } from "@/components/contratistas/ContractorTypeFields";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { register_provider_action } from "@/lib/contratistas/acciones";
import { get_translator } from "@/lib/idioma/idioma";

/** Autorregistro de empresas contratistas (pública). Queda pendiente hasta que HSEA la valide. */
export default async function ProviderRegistrationPage() {
  const t = await get_translator();
  return (
    <main className="relative flex min-h-screen items-center justify-center bg-brand-navy px-4 py-8">
      <div className="absolute right-4 top-4">
        <LanguageToggle />
      </div>
      <div className="w-full max-w-lg rounded-lg bg-white p-8 shadow-lg">
        <h1 className="mb-1 text-3xl uppercase text-brand-navy">{t("providerRegistration.title")}</h1>
        <p className="mb-5 text-sm text-neutral-dark">
          {t("providerRegistration.intro")}
        </p>

        <AdminForm action={register_provider_action} submitLabel={t("providerRegistration.submit")} className="space-y-3">
          <div>
            <label htmlFor="name" className={labelClass}>{t("providerRegistration.name")}</label>
            <input id="name" name="name" required className={inputClass} />
          </div>
          <div>
            <label htmlFor="taxId" className={labelClass}>{t("providerRegistration.taxId")}</label>
            <input id="taxId" name="taxId" required maxLength={13} className={`${inputClass} uppercase`} />
          </div>
          <div>
            <label htmlFor="imssEmployerRegistration" className={labelClass}>{t("providerRegistration.imss")}</label>
            <input id="imssEmployerRegistration" name="imssEmployerRegistration" className={inputClass} />
          </div>
          <fieldset className="space-y-3 rounded border border-neutral-light p-3">
            <legend className="px-1 text-sm font-bold text-brand-navy">{t("providerRegistration.contactLegend")}</legend>
            <div>
              <label htmlFor="contactFirstName" className={labelClass}>{t("providerRegistration.firstName")}</label>
              <input id="contactFirstName" name="contactFirstName" required className={inputClass} />
            </div>
            <div>
              <label htmlFor="contactPaternalSurname" className={labelClass}>{t("providerRegistration.paternalSurname")}</label>
              <input id="contactPaternalSurname" name="contactPaternalSurname" required className={inputClass} />
            </div>
            <div>
              <label htmlFor="contactMaternalSurname" className={labelClass}>{t("providerRegistration.maternalSurname")}</label>
              <input id="contactMaternalSurname" name="contactMaternalSurname" className={inputClass} />
            </div>
          </fieldset>
          <div>
            <label htmlFor="contactEmail" className={labelClass}>{t("providerRegistration.email")}</label>
            <input id="contactEmail" name="contactEmail" type="email" required className={inputClass} />
          </div>
          <div>
            <label htmlFor="phone" className={labelClass}>{t("providerRegistration.phone")}</label>
            <input id="phone" name="phone" type="tel" className={inputClass} />
          </div>
          <ContractorTypeFields />
          {/* Señuelo para robots: las personas no lo ven ni lo llenan. */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="website">Sitio web</label>
            <input id="website" name="website" tabIndex={-1} autoComplete="off" />
          </div>
        </AdminForm>

        <p className="mt-4 text-center text-sm">
          <Link href="/login?tipo=proveedor" className="text-neutral-dark underline hover:text-brand-navy">
            {t("providerRegistration.haveAccount")}
          </Link>
        </p>
      </div>
    </main>
  );
}
