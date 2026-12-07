import { SubmitButton } from "@/components/ui/SubmitButton";
import { get_today_mx } from "@/lib/data/identidad";
import { primaryButtonClass } from "@/components/administracion/estilos";
import { ContractorPicker } from "@/components/permisos/ContractorPicker";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitAreaField } from "@/components/permisos/PermitAreaField";
import { PermitField } from "@/components/permisos/PermitField";
import { SectionCard } from "@/components/permisos/SectionCard";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { phoneSlug, phoneValidityMonths } from "@/config/ingreso_celular";
import { find_permit_type } from "@/config/tipos_permiso";
import { permisosConfinadosStopCelularEs } from "@/config/mensajes/permisos_confinados_stop_celular";
import { get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { require_permit_actor } from "@/lib/permisos/actor";
import { load_executor_options } from "@/lib/permisos/ejecutantes";
import { create_phone_permit } from "@/lib/permisos/ingreso_celular_acciones";

interface NewPhonePageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function NewPhonePermitPage({ searchParams }: NewPhonePageProps) {
  const { error } = await searchParams;
  const t = await get_translator();
  const executorOptions = await load_executor_options(await require_permit_actor());
  const today = get_today_mx();
  const permitType = find_permit_type(phoneSlug);

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: t("cellPhone.breadcrumb"), href: `/permisos-trabajo/${phoneSlug}` },
          { label: t("cellPhone.form.newBreadcrumb") },
        ]}
      />
      <PageHeader
        title={t("cellPhone.form.title")}
        eyebrow={
          permitType && (
            <span className="rounded-full bg-neutral-light/40 px-2.5 py-0.5 text-xs font-bold text-brand-navy">{permitType.formCode}</span>
          )
        }
        subtitle={t("cellPhone.form.subtitle", { months: phoneValidityMonths })}
      />

      {is_message_key(permisosConfinadosStopCelularEs.cellPhone.form.errors, error) && (
        <FormAlert>{t(`cellPhone.form.errors.${error}`)}</FormAlert>
      )}

      <form action={create_phone_permit} className="space-y-6">
        <SectionCard step={1} title={t("cellPhone.form.generalTitle")} description={t("cellPhone.form.generalDescription")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <PermitAreaField />
            <PermitField label={t("cellPhone.form.date")} name="date" type="date" defaultValue={today} />
            <ContractorPicker options={executorOptions} />
          </div>
        </SectionCard>

        <SectionCard step={2} title={t("cellPhone.form.phoneTitle")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <PermitField label={t("cellPhone.form.brand")} name="phoneBrand" />
            <PermitField label={t("cellPhone.form.model")} name="phoneModel" />
          </div>
        </SectionCard>

        <p className="rounded-xl border border-neutral-light bg-neutral-light/20 px-4 py-3 text-sm">
          {t("cellPhone.form.notice")}
        </p>

        <SubmitButton className={`${primaryButtonClass} px-8`} pendingLabel={t("cellPhone.form.creating")}>
          {t("cellPhone.form.create")}
        </SubmitButton>
      </form>
    </>
  );
}
