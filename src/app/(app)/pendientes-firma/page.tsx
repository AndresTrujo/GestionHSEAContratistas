import Link from "next/link";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_date_mx, get_time_mx } from "@/lib/data/identidad";
import { get_permit_url } from "@/lib/notificaciones/envio";
import { list_pending_signatures } from "@/lib/notificaciones/pendientes";
import { require_permit_actor } from "@/lib/permisos/actor";
import { get_translator } from "@/lib/idioma/idioma";
import { is_jsa_approval_key, is_permit_type_message_slug } from "@/lib/idioma/textos_permiso";
import { jsaSlug } from "@/config/jsa";

/** Título de la pestaña en el idioma elegido (Next exige este nombre). */
// eslint-disable-next-line @typescript-eslint/naming-convention
export async function generateMetadata() {
  const t = await get_translator();
  return { title: t("pendingSignatures.title") };
}

export default async function PendingSignaturesPage() {
  const actor = await require_permit_actor();
  const pending = await list_pending_signatures(actor);
  const t = await get_translator();

  /** Etiqueta del paso de firma; los tipos aún sin traducir conservan la de su configuración. */
  function get_signature_label(permitTypeSlug: string, key: string, fallback: string): string {
    if (permitTypeSlug !== jsaSlug) return fallback;
    // En el JSA, lo que no es autorización es la firma de un participante.
    return is_jsa_approval_key(key) ? t(`jsa.approvals.${key}.label`) : t("pendingSignatures.participant");
  }

  return (
    <>
      <Breadcrumbs items={[{ label: t("nav.home"), href: "/inicio" }, { label: t("pendingSignatures.title") }]} />
      <PageHeader
        title={t("pendingSignatures.title")}
        subtitle={t("pendingSignatures.subtitle")}
      />

      {pending.length === 0 ? (
        <p className="rounded-xl border border-neutral-light bg-white p-5 text-neutral-dark">
          {t("pendingSignatures.empty")}
        </p>
      ) : (
        <ul className="grid gap-3">
          {pending.map(({ permit, signature }) => {
            const slug = permit.permitTypeSlug;
            const typeName = is_permit_type_message_slug(slug)
              ? t(`permits.types.${slug}.name`)
              : (find_permit_type(slug)?.name ?? t("pendingSignatures.permit"));
            const folio = typeof permit.fields.folio === "string" && permit.fields.folio ? permit.fields.folio : t("pendingSignatures.noFolio");
            const signatureLabel = get_signature_label(slug, signature.key, signature.label);
            return (
              <li key={`${permit.id}-${signature.key}`}>
                <Link
                  href={get_permit_url(permit)}
                  className="group flex items-start justify-between gap-4 rounded-xl border border-neutral-light bg-white p-4 shadow-sm transition hover:border-brand-cyan hover:shadow-md"
                >
                  <div className="min-w-0">
                    <span className="mb-1 inline-block rounded-full bg-neutral-light/40 px-2.5 py-0.5 text-xs font-bold text-brand-navy">
                      {typeName}
                    </span>
                    <p className="text-lg font-bold text-brand-navy">{folio}</p>
                    <p className="text-sm text-neutral-dark">
                      {t.rich("pendingSignatures.yourSignature", { label: signatureLabel, strong: (chunks) => <strong>{chunks}</strong> })}
                    </p>
                    <p className="mt-1 text-xs text-neutral-dark">
                      {t("pendingSignatures.lastUpdate", { date: get_date_mx(permit.updatedAt), time: get_time_mx(permit.updatedAt) })}
                    </p>
                  </div>
                  <span className="mt-1 shrink-0 text-sm font-bold text-brand-navy underline underline-offset-2 group-hover:text-brand-navy-alt">
                    {t("pendingSignatures.review")}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
