import { notFound } from "next/navigation";
import { AdminForm } from "@/components/administracion/AdminForm";
import { inputClass, labelClass } from "@/components/administracion/estilos";
import { ProveedoresAccionDetalle } from "@/components/administracion/ProveedoresAccionDetalle";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { DisclosureCard } from "@/components/ui/DisclosureCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge, type BadgeTone } from "@/components/ui/StatusBadge";
import { pinLength, requireSigningPin } from "@/config/seguridad";
import type { ProviderStatus } from "@/domain/contratistas";
import {
  activate_pin_action,
  create_provider_user_action,
  reset_provider_password_action,
  revoke_pin_action,
  link_provider_user_employee_action,
  set_provider_user_active_action,
} from "@/lib/administracion/acciones";
import { format_date } from "@/lib/administracion/etiquetas";
import { get_contractor_type_label } from "@/lib/contratistas/textos";
import { require_employee_permission } from "@/lib/auth/guardas";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { map_in_batches } from "@/lib/lotes";
import { get_translator } from "@/lib/idioma/idioma";

interface ProviderAdministrationPageProps {
  params: Promise<{ providerId: string }>;
}

const statusTones: Record<ProviderStatus, BadgeTone> = {
  ACTIVO: "success",
  SUSPENDIDO: "danger",
  PENDIENTE_VALIDACION: "warning",
};

export default async function ProviderAdministrationPage({ params }: ProviderAdministrationPageProps) {
  const session = await require_employee_permission("contratistas:gestionar");
  const t = await get_translator();
  const { providerId: rawProviderId } = await params;
  const providerId = Number(rawProviderId);
  if (!Number.isSafeInteger(providerId)) notFound();

  const repositories = get_repositories();
  const provider = await repositories.providers.get_provider(providerId);
  if (!provider) notFound();

  const actor = { kind: "EMPLEADO", employeeNumber: session.employeeNumber } as const;
  const [users, staff] = await Promise.all([
    repositories.providerUsers.list_users(providerId, actor),
    repositories.providerEmployees.list_employees(providerId),
  ]);
  const credentials = requireSigningPin
    ? await map_in_batches(users, (user) =>
        repositories.credentials.get_credential({ kind: "USUARIO_PROVEEDOR", providerUserId: user.id }),
      )
    : [];
  const returnPath = `/administracion/proveedores/${providerId}`;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: t("nav.home"), href: "/inicio" },
          { label: t("admin.title"), href: "/administracion" },
          { label: t("admin.sections.proveedores.title"), href: "/administracion/proveedores" },
          { label: provider.name },
        ]}
      />
      <PageHeader
        title={provider.name}
        eyebrow={<StatusBadge tone={statusTones[provider.status]}>{t(`admin.providers.status.${provider.status}`)}</StatusBadge>}
        subtitle={
          <>
            {provider.taxId} · {provider.contactEmail} ·{" "}
            {provider.contractorTypes.map((code) => get_contractor_type_label(t, code, provider.otherContractorType)).join(", ")}
          </>
        }
      />

      <section className="mb-6" aria-labelledby="cuentas-acceso">
        <h2 id="cuentas-acceso" className="mb-3 text-2xl uppercase">
          {t("admin.providerDetail.accountsTitle")}
        </h2>
        {users.length === 0 ? (
          <p className="rounded-xl border border-neutral-light bg-white p-5 text-sm text-neutral-dark shadow-sm">
            {t("admin.providerDetail.noAccounts")}
          </p>
        ) : (
          <ul className="space-y-3">
            {users.map((user, index) => {
              const credential = credentials[index];
              return (
                <li key={user.id} className="rounded-xl border border-neutral-light bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-lg font-bold text-brand-navy">{user.name}</p>
                      <p className="text-sm text-neutral-dark">
                        {user.isAdministrator ? t("admin.providerDetail.administrator") : t("admin.providerDetail.user")}
                        {user.providerEmployeeId !== null && t("admin.providerDetail.collaborator", { id: user.providerEmployeeId })}
                      </p>
                      <p className="mt-1 text-sm">
                        <span className="font-bold text-brand-navy">{t("admin.providerDetail.username")}</span>
                        <code>{user.username}</code>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={user.active ? "success" : "danger"}>{user.active ? t("admin.providerDetail.active") : t("admin.providerDetail.inactive")}</StatusBadge>
                      {requireSigningPin && (
                        <StatusBadge tone={credential ? "success" : "neutral"}>
                          {credential ? t("admin.providerDetail.pinActive") : t("admin.providerDetail.noPin")}
                        </StatusBadge>
                      )}
                    </div>
                  </div>
                  {(user.mustChangePassword || user.lockedUntil) && (
                    <div className="mt-2 space-y-1 text-sm">
                      {user.mustChangePassword && <p>{t("admin.providerDetail.mustChangePassword")}</p>}
                      {user.lockedUntil && (
                        <p className="font-bold text-red-700">{t("admin.providerDetail.lockedUntil", { date: format_date(user.lockedUntil) })}</p>
                      )}
                    </div>
                  )}

                  <div className="mt-4 flex flex-col items-start gap-2 border-t border-neutral-light pt-4">
                    <ProveedoresAccionDetalle label={t("admin.providerDetail.linkEmployee")}>
                      <AdminForm action={link_provider_user_employee_action} submitLabel={t("admin.providerDetail.save")} variant="secondary" className="space-y-2">
                        <input type="hidden" name="providerId" value={provider.id} />
                        <input type="hidden" name="userId" value={user.id} />
                        <select
                          name="providerEmployeeId"
                          aria-label={t("admin.providerDetail.collaboratorLabel")}
                          defaultValue={user.providerEmployeeId ?? ""}
                          className={inputClass}
                        >
                          <option value="">{t("admin.providerDetail.noneAdministrative")}</option>
                          {staff.map((member) => (
                            <option key={member.id} value={member.id}>
                              {[member.firstName, member.paternalSurname, member.maternalSurname].filter(Boolean).join(" ")}
                            </option>
                          ))}
                        </select>
                        <input name="reason" aria-label={t("admin.common.reason")} placeholder={t("admin.common.reasonRequired")} required className={inputClass} />
                      </AdminForm>
                    </ProveedoresAccionDetalle>
                    <ProveedoresAccionDetalle label={t("admin.providerDetail.resetPassword")}>
                      <AdminForm action={reset_provider_password_action} submitLabel={t("admin.providerDetail.reset")} variant="secondary">
                        <input type="hidden" name="providerId" value={provider.id} />
                        <input type="hidden" name="userId" value={user.id} />
                      </AdminForm>
                    </ProveedoresAccionDetalle>
                    {requireSigningPin && (
                      <>
                        <ProveedoresAccionDetalle label={credential ? t("admin.common.resetPin") : t("admin.common.activatePin")}>
                          <AdminForm action={activate_pin_action} submitLabel={t("admin.providerDetail.savePin")} className="space-y-2">
                            <input type="hidden" name="kind" value="USUARIO_PROVEEDOR" />
                            <input type="hidden" name="subject" value={user.id} />
                            <input type="hidden" name="returnPath" value={returnPath} />
                            <p className="text-xs text-neutral-dark">{t("admin.providerDetail.pinHint", { digits: pinLength })}</p>
                            <input name="pin" aria-label={t("admin.common.pin")} type="password" inputMode="numeric" autoComplete="off" maxLength={pinLength} required placeholder={t("admin.common.pin")} className={inputClass} />
                            <input name="confirmPin" aria-label={t("admin.common.confirmPin")} type="password" inputMode="numeric" autoComplete="off" maxLength={pinLength} required placeholder={t("admin.common.confirmPin")} className={inputClass} />
                          </AdminForm>
                        </ProveedoresAccionDetalle>
                        {credential && (
                          <ProveedoresAccionDetalle label={t("admin.common.revokePin")} tone="danger">
                            <AdminForm action={revoke_pin_action} submitLabel={t("admin.common.revokePin")} variant="danger">
                              <input type="hidden" name="kind" value="USUARIO_PROVEEDOR" />
                              <input type="hidden" name="subject" value={user.id} />
                              <input type="hidden" name="returnPath" value={returnPath} />
                              <input name="reason" aria-label={t("admin.common.reason")} placeholder={t("admin.common.reasonRequired")} required className={inputClass} />
                            </AdminForm>
                          </ProveedoresAccionDetalle>
                        )}
                      </>
                    )}
                    <ProveedoresAccionDetalle label={user.active ? t("admin.providerDetail.deleteAccount") : t("admin.providerDetail.reactivateAccount")} tone={user.active ? "danger" : "default"}>
                      <AdminForm
                        action={set_provider_user_active_action}
                        submitLabel={user.active ? t("admin.providerDetail.deleteAccount") : t("admin.providerDetail.reactivate")}
                        variant={user.active ? "danger" : "primary"}
                      >
                        <p className="mb-2 text-xs text-neutral-dark">
                          {user.active
                            ? t("admin.providerDetail.deactivateHint")
                            : t("admin.providerDetail.reactivateHint")}
                        </p>
                        <input type="hidden" name="providerId" value={provider.id} />
                        <input type="hidden" name="userId" value={user.id} />
                        <input type="hidden" name="active" value={user.active ? "false" : "true"} />
                        <input name="reason" aria-label={t("admin.common.reason")} placeholder={t("admin.common.reasonRequired")} required className={inputClass} />
                      </AdminForm>
                    </ProveedoresAccionDetalle>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <DisclosureCard
        title={t("admin.providerDetail.createTitle")}
        description={t("admin.providerDetail.createDescription")}
        defaultOpen={users.length === 0}
      >
        <AdminForm action={create_provider_user_action} submitLabel={t("admin.providerDetail.createSubmit")} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="providerId" value={provider.id} />
          <div>
            <label htmlFor="firstName" className={labelClass}>{t("admin.providerDetail.firstName")}</label>
            <input id="firstName" name="firstName" required className={inputClass} />
          </div>
          <div>
            <label htmlFor="paternalSurname" className={labelClass}>{t("admin.providerDetail.paternalSurname")}</label>
            <input id="paternalSurname" name="paternalSurname" required className={inputClass} />
          </div>
          <div>
            <label htmlFor="maternalSurname" className={labelClass}>{t("admin.providerDetail.maternalSurname")}</label>
            <input id="maternalSurname" name="maternalSurname" className={inputClass} />
          </div>
          <div>
            <label htmlFor="email" className={labelClass}>{t("admin.providerDetail.email")}</label>
            <input id="email" name="email" type="email" className={inputClass} />
          </div>
          <div>
            <label htmlFor="providerEmployeeId" className={labelClass}>{t("admin.providerDetail.ownerEmployee")}</label>
            <select id="providerEmployeeId" name="providerEmployeeId" className={inputClass} defaultValue="">
              <option value="">{t("admin.providerDetail.noneAdministrative")}</option>
              {staff.map((member) => (
                <option key={member.id} value={member.id}>
                  {[member.firstName, member.paternalSurname, member.maternalSurname].filter(Boolean).join(" ")}
                </option>
              ))}
            </select>
          </div>
          <label className="flex min-h-11 items-center gap-2 self-end text-sm">
            <input type="checkbox" name="isAdministrator" className="size-5 accent-brand-green" />
            {t("admin.providerDetail.isAdministrator")}
          </label>
        </AdminForm>
      </DisclosureCard>
    </>
  );
}
