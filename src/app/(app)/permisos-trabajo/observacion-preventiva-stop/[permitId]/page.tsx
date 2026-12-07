import { DeletePermitButton } from "@/components/permisos/DeletePermitButton";
import { notFound } from "next/navigation";
import { DetailCard } from "@/components/permisos/DetailCard";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitDetailHeader } from "@/components/permisos/PermitDetailHeader";
import { SectionCard } from "@/components/permisos/SectionCard";
import { SignatureBox, format_date_time } from "@/components/permisos/SignatureBox";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import {
  damageClasses,
  stopCategories,
  stopSignatures,
  stopSlug,
} from "@/config/observacion_stop";
import { es } from "@/config/mensajes/es";
import { permisosConfinadosStopCelularEs } from "@/config/mensajes/permisos_confinados_stop_celular";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_locale, get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { can_access_permit, require_permit_actor } from "@/lib/permisos/actor";
import { sign_stop_observation } from "@/lib/permisos/observacion_stop_acciones";

interface StopDetailPageProps {
  params: Promise<{ permitId: string }>;
  searchParams: Promise<{ error?: string }>;
}

const stopErrors = permisosConfinadosStopCelularEs.stop.detail.errors;

export default async function StopObservationDetailPage({
  params,
  searchParams,
}: StopDetailPageProps) {
  const { permitId } = await params;
  const { error } = await searchParams;
  const t = await get_translator();
  const locale = await get_locale();
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(permitId);
  const actor = await require_permit_actor();
  if (!permit || permit.fields.deletedAt || permit.permitTypeSlug !== stopSlug || !can_access_permit(actor, permit)) notFound();

  const events = await repositories.audit.list_events_by_entity("permisos_trabajo", permit.id);
  const damage = damageClasses.find((item) => item.value === permit.fields.damageClass);
  const canSign = permit.status === "submitted";
  const permitType = find_permit_type(stopSlug);
  const permitFields = permit.fields;
  // Se traducen los slugs guardados; el texto libre "Otro" se muestra tal cual lo capturaron.
  const selectedCategories = stopCategories
    .map((category) => {
      const slugs = String(permitFields[category.key] ?? "").split(",");
      const selected: string[] = category.items
        .filter((item) => slugs.includes(item.slug))
        .map((item) => t(`stop.items.${item.slug}`));
      const other = permitFields[`${category.key}Other`];
      if (typeof other === "string" && other) selected.push(t("stop.detail.otherValue", { value: other }));
      return { category, selected };
    })
    .filter((entry) => entry.selected.length > 0);
  // Los mensajes propios del formato tienen prioridad sobre los generales de firma.
  const errorMessage = is_message_key(stopErrors, error)
    ? t(`stop.detail.errors.${error}`)
    : is_message_key(es.signErrors, error)
      ? t(`signErrors.${error}`)
      : undefined;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: t("stop.breadcrumb"), href: `/permisos-trabajo/${stopSlug}` },
          { label: String(permit.fields.folio) },
        ]}
      />
      <PermitDetailHeader
        folio={String(permit.fields.folio)}
        typeName={t(`permits.types.${stopSlug}.name`)}
        formCode={permitType?.formCode}
        status={permit.status}
      >
        {actor.isAdmin === true && <div className="mb-5"><DeletePermitButton permitId={permit.id} /></div>}
        {damage && (
          <p className="mb-5">
            <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${damage.className}`}>
              {t("stop.detail.damageBadge", { value: damage.value, level: t(`stop.damage.${damage.value}.level`) })}
            </span>
          </p>
        )}
        {errorMessage && <FormAlert>{errorMessage}</FormAlert>}
      </PermitDetailHeader>

      <DetailCard
        items={[
          {
            label: t("stop.detail.observer"),
            value: (
              <>
                {String(permit.fields.observerName)}{" "}
                <span className="text-sm text-neutral-dark">
                  {t("stop.detail.registeredBy", { employeeNumber: permit.requestedByEmployeeNumber })}
                </span>
              </>
            ),
          },
          ...(permit.fields.observedName ? [{ label: t("stop.detail.observed"), value: String(permit.fields.observedName) }] : []),
          ...(permit.fields.supervisorName ? [{ label: t("stop.detail.supervisor"), value: String(permit.fields.supervisorName) }] : []),
          { label: t("stop.detail.date"), value: String(permit.fields.date) },
          { label: t("stop.detail.location"), value: String(permit.fields.location) },
          { label: t("stop.detail.company"), value: String(permit.fields.company) },
        ]}
      />

      {selectedCategories.length > 0 && (
        <div className="mb-6">
          <SectionCard title={t("stop.detail.observedTitle")}>
            <div className="grid gap-4 sm:grid-cols-2">
              {selectedCategories.map(({ category, selected }) => (
                <div key={category.key}>
                  <h3 className="text-sm font-bold uppercase tracking-wide text-neutral-dark">{t(`stop.categories.${category.key}`)}</h3>
                  <ul className="list-inside list-disc text-sm">
                    {selected.map((label) => (
                      <li key={label}>{label}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      <DetailCard
        items={[
          {
            label: t("stop.detail.description"),
            value: <span className="whitespace-pre-wrap">{String(permit.fields.description)}</span>,
            wide: true,
          },
          {
            label: t("stop.detail.actions"),
            value: <span className="whitespace-pre-wrap">{String(permit.fields.actions)}</span>,
            wide: true,
          },
        ]}
      />

      <div className="mb-6">
        <SectionCard title={t("stop.detail.signaturesTitle")}>
          <div className="grid gap-3 sm:grid-cols-2">
            {stopSignatures.map((item) => (
              <SignatureBox
                key={item.key}
                action={sign_stop_observation}
                permit={permit}
                signatureKey={item.key}
                label={t(`stop.signatures.${item.key}`)}
                canSign={canSign}
              />
            ))}
          </div>
        </SectionCard>
      </div>

      <SectionCard title={t("stop.detail.historyTitle")}>
        <ol className="space-y-2 border-l-2 border-neutral-light pl-4 text-sm">
          {events.map((event) => (
            <li key={event.id}>
              <span className="font-bold">{String(event.details.event ?? event.action)}</span>
              {event.details.key ? ` (${String(event.details.key)})` : ""}
              <span className="block text-xs text-neutral-dark">
                {format_date_time(event.occurredAt, locale)} · {event.actorId}
              </span>
            </li>
          ))}
        </ol>
      </SectionCard>
    </>
  );
}
