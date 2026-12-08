import { AdminIcon } from "@/components/administracion/AdminIcon";
import { ServerErrorAlert } from "@/components/administracion/ServerErrorAlert";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { ModuleCard } from "@/components/ui/ModuleCard";
import { PageHeader } from "@/components/ui/PageHeader";
import type { PermissionCode } from "@/config/permisos";
import { require_employee_session } from "@/lib/auth/guardas";
import { get_translator } from "@/lib/idioma/idioma";
import { alertWindowHours, count_recent_server_errors } from "@/lib/registro/alerta";

/** Secciones del módulo; el slug es el último segmento de la ruta y la llave de su texto en `admin.sections`. */
const sections: { slug: "roles" | "empleados" | "organizacion" | "auditoria" | "registro-servidor" | "proveedores" | "dispositivos"; permission: PermissionCode }[] = [
  { slug: "roles", permission: "roles:administrar" },
  { slug: "empleados", permission: "organizacion:administrar" },
  { slug: "organizacion", permission: "organizacion:administrar" },
  { slug: "auditoria", permission: "auditoria:ver" },
  { slug: "registro-servidor", permission: "auditoria:ver" },
  { slug: "proveedores", permission: "contratistas:gestionar" },
  { slug: "dispositivos", permission: "roles:administrar" },
];

export default async function AdministrationPage() {
  const session = await require_employee_session();
  const t = await get_translator();
  const visible = sections.filter((section) => session.permissions.includes(section.permission));
  const recentErrors = session.permissions.includes("auditoria:ver") ? await count_recent_server_errors() : null;

  return (
    <>
      <Breadcrumbs items={[{ label: t("nav.home"), href: "/inicio" }, { label: t("admin.title") }]} />
      <PageHeader title={t("admin.title")} subtitle={t("admin.subtitle")} />
      {recentErrors !== null && recentErrors > 0 && (
        <ServerErrorAlert count={recentErrors} windowHours={alertWindowHours} showLink />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {visible.map((section) => (
          <ModuleCard
            key={section.slug}
            title={t(`admin.sections.${section.slug}.title`)}
            description={t(`admin.sections.${section.slug}.description`)}
            href={`/administracion/${section.slug}`}
            icon={<AdminIcon slug={section.slug} />}
          />
        ))}
      </div>
    </>
  );
}
