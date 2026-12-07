import { SubmitButton } from "@/components/ui/SubmitButton";
import { get_today_mx } from "@/lib/data/identidad";
import { inputClass, labelClass, primaryButtonClass } from "@/components/administracion/estilos";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitAreaField } from "@/components/permisos/PermitAreaField";
import { PermitField } from "@/components/permisos/PermitField";
import { RequesterUnitField } from "@/components/permisos/RequesterUnitField";
import { SectionCard } from "@/components/permisos/SectionCard";
import { StopPeopleFields } from "@/components/permisos/StopPeopleFields";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  damageClasses,
  stopCategories,
  stopSlug,
} from "@/config/observacion_stop";
import { find_permit_type } from "@/config/tipos_permiso";
import { permisosConfinadosStopCelularEs } from "@/config/mensajes/permisos_confinados_stop_celular";
import { get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { require_permit_actor } from "@/lib/permisos/actor";
import { load_executor_options } from "@/lib/permisos/ejecutantes";
import { create_stop_observation } from "@/lib/permisos/observacion_stop_acciones";

interface NewStopPageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function NewStopObservationPage({
  searchParams,
}: NewStopPageProps) {
  const { error } = await searchParams;
  const t = await get_translator();
  const executorOptions = await load_executor_options(await require_permit_actor());
  const today = get_today_mx();
  const permitType = find_permit_type(stopSlug);

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: t("stop.breadcrumb"), href: `/permisos-trabajo/${stopSlug}` },
          { label: t("stop.form.newBreadcrumb") },
        ]}
      />
      <PageHeader
        title={t("stop.form.title")}
        eyebrow={
          permitType && (
            <span className="rounded-full bg-neutral-light/40 px-2.5 py-0.5 text-xs font-bold text-brand-navy">{permitType.formCode}</span>
          )
        }
        subtitle={t("stop.form.subtitle")}
      />

      {is_message_key(permisosConfinadosStopCelularEs.stop.form.errors, error) && (
        <FormAlert>{t(`stop.form.errors.${error}`)}</FormAlert>
      )}

      <form action={create_stop_observation} className="space-y-6">
        <SectionCard step={1} title={t("stop.form.generalTitle")} description={t("stop.form.generalDescription")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <PermitAreaField />
            <PermitField label={t("stop.form.date")} name="date" type="date" defaultValue={today} />
            <PermitField label={t("stop.form.location")} name="location" />
            <RequesterUnitField name="company" />
          </div>
        </SectionCard>

        <SectionCard step={2} title={t("stop.form.peopleTitle")} description={t("stop.form.peopleDescription")}>
          <StopPeopleFields options={executorOptions} />
        </SectionCard>

        <SectionCard
          step={3}
          title={t("stop.form.categoriesTitle")}
          description={t("stop.form.categoriesDescription")}
        >
          <div className="space-y-4">
            {stopCategories.map((category) => (
              <fieldset key={category.key} className="rounded-xl border border-neutral-light p-4">
                <legend className="px-2 text-sm font-bold uppercase tracking-wide text-neutral-dark">{t(`stop.categories.${category.key}`)}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {category.items.map((item) => (
                    <label
                      key={item.slug}
                      className="flex min-h-11 items-center gap-2 rounded-lg border border-neutral-light px-3 text-sm sm:min-h-10"
                    >
                      <input type="checkbox" name={category.key} value={item.slug} className="h-4 w-4" />
                      {t(`stop.items.${item.slug}`)}
                    </label>
                  ))}
                  <input
                    name={`${category.key}Other`}
                    placeholder={t("stop.form.other")}
                    aria-label={t("stop.form.otherAria", { category: t(`stop.categories.${category.key}`) })}
                    className={inputClass}
                  />
                </div>
              </fieldset>
            ))}
          </div>
        </SectionCard>

        <SectionCard step={4} title={t("stop.form.descriptionTitle")}>
          <label htmlFor="campo-description" className={labelClass}>
            {t("stop.form.descriptionLabel")}
          </label>
          <textarea id="campo-description" name="description" required rows={5} className={inputClass} />
        </SectionCard>

        <SectionCard step={5} title={t("stop.form.damageTitle")} description={t("stop.form.damageDescription")}>
          <fieldset>
            <legend className="sr-only">{t("stop.form.damageLegend")}</legend>
            <div className="space-y-2">
              {damageClasses.map((item) => (
                <label
                  key={item.value}
                  className="flex min-h-11 items-start gap-3 rounded-lg border border-neutral-light p-3 text-sm has-[:checked]:border-brand-navy has-[:checked]:ring-2 has-[:checked]:ring-brand-cyan"
                >
                  <input type="radio" name="damageClass" value={item.value} required className="mt-1 h-4 w-4" />
                  <span className={`w-24 shrink-0 rounded px-2 py-1 text-center font-bold ${item.className}`}>
                    {t(`stop.damage.${item.value}.level`)} · {item.value}
                  </span>
                  <span>{t(`stop.damage.${item.value}.description`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </SectionCard>

        <SectionCard step={6} title={t("stop.form.actionsTitle")}>
          <label htmlFor="campo-actions" className={labelClass}>
            {t("stop.form.actionsLabel")}
          </label>
          <textarea id="campo-actions" name="actions" required rows={5} className={inputClass} />
        </SectionCard>

        <SubmitButton className={`${primaryButtonClass} px-8`} pendingLabel={t("stop.form.creating")}>
          {t("stop.form.create")}
        </SubmitButton>
      </form>
    </>
  );
}
