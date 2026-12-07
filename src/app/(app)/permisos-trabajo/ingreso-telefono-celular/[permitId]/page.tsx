import { DeletePermitButton } from "@/components/permisos/DeletePermitButton";
import { notFound } from "next/navigation";
import { DetailCard } from "@/components/permisos/DetailCard";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitDetailHeader } from "@/components/permisos/PermitDetailHeader";
import { SectionCard } from "@/components/permisos/SectionCard";
import { SignatureBox, format_date_time } from "@/components/permisos/SignatureBox";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import {
  get_phone_valid_until,
  phoneSignatures,
  phoneSlug,
} from "@/config/ingreso_celular";
import { es } from "@/config/mensajes/es";
import { permisosConfinadosStopCelularEs } from "@/config/mensajes/permisos_confinados_stop_celular";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_locale, get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";
import { can_access_permit, require_permit_actor } from "@/lib/permisos/actor";
import { sign_phone_permit } from "@/lib/permisos/ingreso_celular_acciones";

interface PhoneDetailPageProps {
  params: Promise<{ permitId: string }>;
  searchParams: Promise<{ error?: string }>;
}

const phoneErrors = permisosConfinadosStopCelularEs.cellPhone.detail.errors;

export default async function PhonePermitDetailPage({
  params,
  searchParams,
}: PhoneDetailPageProps) {
  const { permitId } = await params;
  const { error } = await searchParams;
  const t = await get_translator();
  const locale = await get_locale();
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(permitId);
  const actor = await require_permit_actor();
  if (!permit || permit.fields.deletedAt || permit.permitTypeSlug !== phoneSlug || !can_access_permit(actor, permit)) notFound();

  const events = await repositories.audit.list_events_by_entity("permisos_trabajo", permit.id);
  const validUntil = get_phone_valid_until(permit);
  const isExpired = validUntil !== null && validUntil.getTime() < Date.now();
  const canSign = permit.status === "submitted";
  const permitType = find_permit_type(phoneSlug);
  // Los mensajes propios del oficio tienen prioridad sobre los generales de firma.
  const errorMessage = is_message_key(phoneErrors, error)
    ? t(`cellPhone.detail.errors.${error}`)
    : is_message_key(es.signErrors, error)
      ? t(`signErrors.${error}`)
      : undefined;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: t("cellPhone.breadcrumb"), href: `/permisos-trabajo/${phoneSlug}` },
          { label: String(permit.fields.folio) },
        ]}
      />
      <PermitDetailHeader
        folio={String(permit.fields.folio)}
        typeName={t(`permits.types.${phoneSlug}.name`)}
        formCode={permitType?.formCode}
        status={permit.status}
      >
        {actor.isAdmin === true && <div className="mb-5"><DeletePermitButton permitId={permit.id} /></div>}
        {errorMessage && <FormAlert>{errorMessage}</FormAlert>}
        {validUntil && (
          <p
            className={`mb-5 rounded-xl border px-4 py-3 text-sm font-bold ${
              isExpired ? "border-red-300 bg-red-50 text-red-900" : "border-brand-green bg-green-50 text-green-900"
            }`}
          >
            {isExpired
              ? t("cellPhone.detail.expiredOn", { date: format_date_time(validUntil.toISOString(), locale) })
              : t("cellPhone.detail.validUntil", { date: format_date_time(validUntil.toISOString(), locale) })}
          </p>
        )}
      </PermitDetailHeader>

      <p className="mb-6 rounded-xl border border-neutral-light bg-white p-5 text-sm shadow-sm">
        {t.rich("cellPhone.detail.authorization", {
          name: String(permit.fields.contractorName),
          company: String(permit.fields.company),
          strong: (chunks) => <strong>{chunks}</strong>,
        })}
      </p>

      <DetailCard
        items={[
          { label: t("cellPhone.detail.date"), value: String(permit.fields.date) },
          { label: t("cellPhone.detail.registeredBy"), value: permit.requestedByEmployeeNumber },
          { label: t("cellPhone.detail.brand"), value: String(permit.fields.phoneBrand) },
          { label: t("cellPhone.detail.model"), value: String(permit.fields.phoneModel) },
        ]}
      />

      <div className="mb-6">
        <SectionCard title={t("cellPhone.detail.signaturesTitle")}>
          <div className="grid gap-3 sm:grid-cols-3">
            {phoneSignatures.map((item) => (
              <SignatureBox
                key={item.key}
                action={sign_phone_permit}
                permit={permit}
                signatureKey={item.key}
                label={t(`cellPhone.signatures.${item.key}`)}
                canSign={canSign}
              />
            ))}
          </div>
        </SectionCard>
      </div>

      <SectionCard title={t("cellPhone.detail.historyTitle")}>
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
