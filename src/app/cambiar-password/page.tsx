import { SubmitButton } from "@/components/ui/SubmitButton";
import { redirect } from "next/navigation";
import { change_password_action, logout_action } from "@/lib/auth/acciones";
import { minPasswordLength } from "@/lib/auth/secreto";
import { get_session } from "@/lib/auth/sesion";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { es } from "@/config/mensajes/es";
import { get_translator } from "@/lib/idioma/idioma";
import { is_message_key } from "@/lib/idioma/textos_permiso";

interface ChangePasswordPageProps {
  searchParams: Promise<{ error?: string }>;
}

const inputClass =
  "mb-3 w-full rounded border border-neutral-light px-3 py-2 focus:border-brand-cyan focus:outline-none focus:ring-2 focus:ring-brand-cyan";
const labelClass = "mb-1 block text-sm font-bold text-brand-navy";

export default async function ChangePasswordPage({ searchParams }: ChangePasswordPageProps) {
  const session = await get_session();
  if (!session || session.kind !== "USUARIO_PROVEEDOR") redirect("/login?tipo=proveedor");

  const { error } = await searchParams;
  const t = await get_translator();
  const errorMessage = is_message_key(es.changePassword.errors, error)
    ? t(`changePassword.errors.${error}`, { min: minPasswordLength })
    : undefined;

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-brand-navy px-4">
      <div className="absolute right-4 top-4">
        <LanguageToggle />
      </div>
      <div className="w-full max-w-sm rounded-lg bg-white p-8 shadow-lg">
        <h1 className="mb-1 text-3xl uppercase text-brand-navy">{t("changePassword.title")}</h1>
        <p className="mb-5 text-sm text-neutral-dark">
          {session.mustChangePassword
            ? t("changePassword.temporary")
            : t("changePassword.define")}
        </p>

        {errorMessage && (
          <p role="alert" className="mb-3 text-sm text-red-700">
            {errorMessage}
          </p>
        )}

        <form action={change_password_action}>
          <label htmlFor="currentPassword" className={labelClass}>
            {t("changePassword.current")}
          </label>
          <input
            id="currentPassword"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            autoFocus
            className={inputClass}
          />
          <label htmlFor="newPassword" className={labelClass}>
            {t("changePassword.new")}
          </label>
          <input
            id="newPassword"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            className={inputClass}
          />
          <label htmlFor="confirmPassword" className={labelClass}>
            {t("changePassword.confirm")}
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            className={inputClass}
          />
          <SubmitButton className="mt-2 w-full rounded bg-brand-green px-4 py-2 font-bold text-white hover:opacity-90" pendingLabel={t("changePassword.saving")}>
            {t("changePassword.save")}
          </SubmitButton>
        </form>

        <form action={logout_action} className="mt-4 text-center">
          <button type="submit" className="text-sm text-neutral-dark underline hover:text-brand-navy">
            {t("common.signOut")}
          </button>
        </form>
      </div>
    </main>
  );
}
