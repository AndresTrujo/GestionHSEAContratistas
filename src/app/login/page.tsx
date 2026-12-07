import Image from "next/image";
import Link from "next/link";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { es, type Messages } from "@/config/mensajes/es";
import { login_employee_action, login_provider_action } from "@/lib/auth/acciones";
import { safe_next_path, with_next } from "@/lib/auth/destino";
import { get_translator } from "@/lib/idioma/idioma";

interface LoginPageProps {
  searchParams: Promise<{ error?: string; tipo?: string; espera?: string; next?: string }>;
}

type LoginErrorCode = keyof Messages["login"]["errors"];

/** Códigos de error que llegan en la URL (`?error=`); los demás se ignoran. */
function is_login_error_code(value: string | undefined): value is LoginErrorCode {
  return value !== undefined && Object.hasOwn(es.login.errors, value);
}

const inputClass =
  "mb-4 min-h-11 w-full rounded-lg border border-neutral-dark/60 bg-white px-3 py-2 text-base text-brand-navy focus:border-brand-navy focus:outline-none focus:ring-2 focus:ring-brand-cyan";
const labelClass = "mb-1 block text-sm font-bold text-brand-navy";
const submitClass =
  "mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-brand-green px-4 py-2 font-bold text-white shadow-sm transition hover:brightness-95";

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error, tipo, espera, next } = await searchParams;
  const t = await get_translator();
  const nextPath = safe_next_path(next);
  const isProvider = tipo === "proveedor";
  const requestedWait = Number(espera);
  const waitSeconds = Number.isFinite(requestedWait) && requestedWait > 0 ? requestedWait : 60;
  const wait = waitSeconds < 60
    ? t("login.waitSeconds", { count: waitSeconds })
    : t("login.waitMinutes", { count: Math.ceil(waitSeconds / 60) });
  const errorMessage =
    error === "throttled"
      ? t("login.throttled", { wait })
      : is_login_error_code(error)
        ? t(`login.errors.${error}`)
        : undefined;

  const get_tab_class = (active: boolean) =>
    `flex min-h-11 flex-1 items-center justify-center rounded-md px-3 text-center text-sm font-bold transition ${
      active
        ? "bg-white text-brand-navy shadow-sm"
        : "text-neutral-dark hover:text-brand-navy"
    }`;

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-brand-navy px-4 py-16">
      <div className="absolute right-4 top-4">
        <LanguageToggle />
      </div>
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <Image src="/logos/tfs.png" alt={t("common.tfsLogo")} width={360} height={143} priority className="mx-auto mb-6 h-16 w-auto" />
        <p className="mb-1 text-xs font-bold uppercase tracking-widest text-neutral-dark">{t("login.platform")}</p>
        <h1 className="mb-6 text-3xl uppercase leading-tight text-brand-navy">
          {t.rich("common.brand", { accent: (chunks) => <span className="text-brand-green">{chunks}</span> })}
        </h1>

        <nav aria-label={t("login.accessType")} className="mb-6 flex gap-1 rounded-lg bg-neutral-light/40 p-1">
          <Link href={with_next("/login", nextPath)} aria-current={!isProvider ? "page" : undefined} className={get_tab_class(!isProvider)}>
            {t("login.employeeTab")}
          </Link>
          <Link href={with_next("/login?tipo=proveedor", nextPath)} aria-current={isProvider ? "page" : undefined} className={get_tab_class(isProvider)}>
            {t("login.providerTab")}
          </Link>
        </nav>

        {errorMessage && (
          <p role="alert" className="mb-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
            {errorMessage}
          </p>
        )}

        {isProvider ? (
          <form action={login_provider_action}>
            {nextPath && <input type="hidden" name="next" value={nextPath} />}
            <label htmlFor="username" className={labelClass}>
              {t("login.username")}
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoFocus
              maxLength={8}
              className={inputClass}
            />
            <label htmlFor="password" className={labelClass}>
              {t("login.password")}
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              className={inputClass}
            />
            <SubmitButton className={submitClass} pendingLabel={t("login.submitting")}>
              {t("login.submit")}
            </SubmitButton>
          </form>
        ) : (
          <form action={login_employee_action}>
            {nextPath && <input type="hidden" name="next" value={nextPath} />}
            <label htmlFor="employeeNumber" className={labelClass}>
              {t("login.employeeNumber")}
            </label>
            <input
              id="employeeNumber"
              name="employeeNumber"
              type="text"
              inputMode="numeric"
              autoComplete="username"
              autoFocus
              className={inputClass}
            />
            <SubmitButton className={submitClass} pendingLabel={t("login.submitting")}>
              {t("login.submit")}
            </SubmitButton>
          </form>
        )}

        {isProvider && (
          <Link
            href="/registro-proveedor"
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-brand-navy px-4 py-2 font-bold text-white shadow-sm transition hover:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-cyan"
          >
            {t("login.registerCompany")}
          </Link>
        )}
      </div>
    </main>
  );
}
