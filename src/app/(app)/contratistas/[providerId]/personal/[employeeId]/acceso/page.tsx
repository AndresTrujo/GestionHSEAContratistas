import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { cardClass } from "@/components/administracion/estilos";
import { SemaphoreBadge } from "@/components/contratistas/SemaphoreBadge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { build_access_url, create_access_token } from "@/lib/acceso/token_acceso";
import { get_app_base_url } from "@/lib/acceso/url_base";
import { can_manage_provider, require_provider_access } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_translator } from "@/lib/idioma/idioma";

interface AccessPageProps {
  params: Promise<{ providerId: string; employeeId: string }>;
}

/**
 * Pantalla de acceso a planta del colaborador: nombre, puesto, compañía, fotografía y QR para la caseta.
 * Solo se genera con semáforo VERDE y fotografía vigente; el QR se vuelve a validar en vivo al escanearlo.
 */
export default async function EmployeeAccessPage({ params }: AccessPageProps) {
  const { providerId: rawProviderId, employeeId: rawEmployeeId } = await params;
  const providerId = Number(rawProviderId);
  const employeeId = Number(rawEmployeeId);
  if (!Number.isSafeInteger(providerId) || !Number.isSafeInteger(employeeId)) notFound();
  const session = await require_provider_access(providerId, employeeId);
  const t = await get_translator();

  const repositories = get_repositories();
  const employee = await repositories.providerEmployees.get_employee(employeeId);
  if (!employee || employee.providerId !== providerId) notFound();

  const [provider, semaphoreState, photo] = await Promise.all([
    repositories.providers.get_provider(providerId),
    repositories.providerEmployees.get_semaphore(employeeId),
    repositories.providerEmployees.get_current_photo(employeeId),
  ]);
  const semaphore = semaphoreState?.semaphore ?? null;
  const fullName = [employee.firstName, employee.middleName, employee.paternalSurname, employee.maternalSurname]
    .filter(Boolean)
    .join(" ");
  const canGenerate = employee.active && semaphore === "VERDE" && photo !== null;
  const qrImage = canGenerate
    ? // El QR lleva una URL: la cámara nativa del teléfono abre /acceso/qr y el escáner de la app extrae el token.
      await QRCode.toDataURL(build_access_url(await get_app_base_url(), create_access_token(employeeId)), {
        errorCorrectionLevel: "M",
        margin: 2,
        width: 320,
      })
    : null;

  const missing = [
    !employee.active ? t("contractors.access.missingInactive") : null,
    semaphore === "VERDE" ? null : t("contractors.access.missingGreen"),
    photo ? null : t("contractors.access.missingPhoto"),
  ].filter((item): item is string => item !== null);

  const canManage = can_manage_provider(session, providerId);

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          ...(session.kind === "EMPLEADO" ? [{ label: t("modules.contratistas.title"), href: "/contratistas" }] : []),
          ...(canManage || session.kind === "EMPLEADO"
            ? [{ label: t("contractors.common.staff"), href: `/contratistas/${providerId}/personal` }]
            : []),
          { label: fullName, href: `/contratistas/${providerId}/personal/${employeeId}/documentos` },
          { label: t("contractors.access.title") },
        ]}
      />
      <h1 className="mb-4 text-4xl uppercase">{t("contractors.access.title")}</h1>

      {qrImage && photo ? (
        <section className={`${cardClass} mx-auto max-w-sm text-center`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- la foto sale de una ruta protegida con sesión */}
          <img
            src={`/api/colaboradores/${employeeId}/foto`}
            alt={t("contractors.common.photoOf", { name: fullName })}
            className="mx-auto mb-3 h-48 w-40 rounded border border-neutral-light object-cover"
          />
          <h2 className="text-2xl uppercase">{fullName}</h2>
          <p className="text-neutral-dark">{employee.jobTitle}</p>
          <p className="mb-3 font-bold text-brand-navy">{provider?.name}</p>
          <p className="mb-2 text-sm">
            {t("contractors.access.semaphoreLabel")} <SemaphoreBadge semaphore={semaphore} />
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen generada en el servidor (data URL) */}
          <img src={qrImage} alt={t("contractors.access.qrAlt")} className="mx-auto h-64 w-64" />
          <p className="mt-2 text-xs text-neutral-dark">
            {t("contractors.access.qrHint")}
          </p>
        </section>
      ) : (
        <section className={cardClass}>
          <p role="alert" className="text-sm text-red-700">
            {t("contractors.access.cannotGenerate", { reasons: missing.join("; ") })}
          </p>
        </section>
      )}

      <p className="mt-4 text-sm">
        <Link
          href={`/contratistas/${providerId}/personal/${employeeId}/documentos`}
          className="font-bold text-brand-navy underline"
        >
          {t("contractors.access.backToRecord")}
        </Link>
      </p>
    </>
  );
}
