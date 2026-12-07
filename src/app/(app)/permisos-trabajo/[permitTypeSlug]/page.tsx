import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_translator } from "@/lib/idioma/idioma";
import { is_permit_type_message_slug } from "@/lib/idioma/textos_permiso";

interface PermitTypePageProps {
  params: Promise<{ permitTypeSlug: string }>;
}

export default async function PermitTypePage({ params }: PermitTypePageProps) {
  const { permitTypeSlug } = await params;
  const permitType = find_permit_type(permitTypeSlug);
  if (!permitType) notFound();
  const t = await get_translator();
  const slug = permitType.slug;
  const text = is_permit_type_message_slug(slug)
    ? {
        name: t(`permits.types.${slug}.name`),
        description: t(`permits.types.${slug}.description`),
        validityNote: t(`permits.types.${slug}.validityNote`),
      }
    : permitType;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("permits.title"), href: "/permisos-trabajo" },
          { label: text.name },
        ]}
      />
      <p className="text-sm text-neutral-dark">
        {permitType.formCode}
      </p>
      <h1 className="mb-2 text-4xl uppercase">{text.name}</h1>
      <p className="mb-1 text-neutral-dark">{text.description}</p>
      <p className="text-sm text-neutral-dark">{text.validityNote}</p>
    </>
  );
}
