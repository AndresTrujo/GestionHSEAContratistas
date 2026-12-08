import { redirect } from "next/navigation";
import { PrepareDeviceCard } from "@/components/sin_conexion/PrepareDeviceCard";
import { ModuleCard } from "@/components/ui/ModuleCard";
import { ModuleIcon } from "@/components/ui/ModuleIcon";
import { appModules, find_module, is_module_visible } from "@/config/modulos";
import { is_hsea_department_employee } from "@/lib/auth/departamento";
import { get_session } from "@/lib/auth/sesion";
import { get_translator } from "@/lib/idioma/idioma";
import { get_pending_signature_count } from "@/lib/notificaciones/pendientes";

export default async function IndexPage() {
  const session = await get_session();
  if (!session) redirect("/login");

  const visibleModules = appModules.filter((appModule) => is_module_visible(appModule, session));
  const firstName = session.name.split(" ")[0] ?? session.name;
  // Acceso directo al JSA: empleados TFS y colaboradores de proveedor (no administradores), igual que el módulo de permisos.
  const permitsModule = find_module("permisos-trabajo");
  const showJsa = permitsModule !== undefined && is_module_visible(permitsModule, session);
  // Colaborador de proveedor con su registro ligado: acceso directo a su QR de entrada a planta.
  const accessHref =
    session.kind === "USUARIO_PROVEEDOR" && !session.isAdministrator && session.providerEmployeeId !== null
      ? `/contratistas/${session.providerId}/personal/${session.providerEmployeeId}/acceso`
      : null;

  // Personal del departamento HSEA: acceso directo al escáner de ingresos (la página exige el permiso de registrar ingresos).
  const canScan =
    session.kind === "EMPLEADO" &&
    session.permissions.includes("contratistas:registrar_ingresos") &&
    (await is_hsea_department_employee(session.employeeNumber));

  // Solo se cuentan las firmas pendientes de quien tiene acceso a permisos; si falla, la tarjeta se muestra sin contador.
  const pendingCount = await get_pending_signature_count(session);
  const canWorkOffline = session.kind === "EMPLEADO" && session.permissions.includes("sin_conexion:usar");
  const t = await get_translator();

  return (
    <>
      <h1 className="text-4xl uppercase">{t("home.title")}</h1>
      <p className="mb-8 mt-1 text-neutral-dark">
        {t.rich("home.greeting", {
          name: firstName,
          strong: (chunks) => <strong className="text-brand-navy">{chunks}</strong>,
        })}
      </p>
      {visibleModules.length === 0 && !showJsa && !accessHref && !canScan && pendingCount === null ? (
        <p className="rounded-xl border border-neutral-light bg-white p-5 text-neutral-dark">
          {t("home.noModules")}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {pendingCount !== null && (
            <ModuleCard
              title={t("home.pendingTitle")}
              description={pendingCount === 0 ? t("home.pendingNone") : t("home.pendingCount", { count: pendingCount })}
              href="/pendientes-firma"
              icon={<ModuleIcon slug="pendientes-firma" />}
              badge={pendingCount}
              badgeLabel={t("common.pendingBadge")}
            />
          )}
          {visibleModules.map((appModule) => (
            <ModuleCard
              key={appModule.slug}
              title={t(`modules.${appModule.slug}.title`)}
              description={t(`modules.${appModule.slug}.description`)}
              href={appModule.href}
              icon={<ModuleIcon slug={appModule.slug} />}
            />
          ))}
          {showJsa && (
            <ModuleCard
              title={t("home.jsaTitle")}
              description={t("home.jsaDescription")}
              href="/permisos-trabajo/analisis-seguridad-jsa"
              icon={<ModuleIcon slug="jsa" />}
            />
          )}
          {canScan && (
            <ModuleCard
              title={t("home.scanTitle")}
              description={t("home.scanDescription")}
              href="/contratistas/ingresos/escanear"
              icon={<ModuleIcon slug="acceso-qr" />}
            />
          )}
          {accessHref && (
            <ModuleCard
              title={t("home.accessQrTitle")}
              description={t("home.accessQrDescription")}
              href={accessHref}
              icon={<ModuleIcon slug="acceso-qr" />}
            />
          )}
        </div>
      )}
      {canWorkOffline && (
        <div className="mt-6">
          <PrepareDeviceCard />
        </div>
      )}
    </>
  );
}
