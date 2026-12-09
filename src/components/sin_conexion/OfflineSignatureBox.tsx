"use client";

import { useLocale, useTranslations } from "use-intl";
import { appTimeZone } from "@/config/idiomas";
import { OfflineSignaturePad } from "./OfflineSignaturePad";

interface OfflineSignatureBoxProps {
  label: string;
  /** Texto de apoyo debajo del título (p. ej. por qué aún no se puede firmar). */
  description?: string;
  /** Firma capturada en el dispositivo (imagen PNG, quién y cuándo); null si falta. */
  signature: { image: string; signerName: string; signedAt: string } | null;
  /** No se puede firmar todavía (faltan firmas previas). */
  disabled?: boolean;
  /** Texto del botón al volver a firmar (las capturas sin conexión permiten corregir antes de subir). */
  resignLabel?: string;
  on_confirm?: (image: string) => Promise<void>;
  /** Solo consulta (resumen de la bandeja): sin botones de firma. */
  readOnly?: boolean;
  /** Firma que no forma parte del flujo (p. ej. autorización Field Service): recuadro atenuado con este texto de apoyo. */
  notRequired?: string;
}

/** Mismo recuadro que `SignatureBox` de la versión en línea, para las firmas que se recaban en el dispositivo. */
export function OfflineSignatureBox({ label, description, signature, disabled = false, resignLabel, on_confirm, readOnly = false, notRequired }: OfflineSignatureBoxProps) {
  const t = useTranslations("signature");
  const locale = useLocale();
  const hasSignature = signature !== null;
  const canSign = !hasSignature && !disabled && !readOnly && on_confirm !== undefined;
  const tone = hasSignature
    ? "border-brand-green bg-green-50/50"
    : notRequired !== undefined
      ? "border-dashed border-neutral-light bg-neutral-light/20 opacity-70"
      : canSign
      ? "border-brand-cyan bg-cyan-50/50"
      : "border-dashed border-neutral-dark/50 bg-white";
  const badgeTone = hasSignature
    ? "bg-green-50 text-green-900 ring-brand-green"
    : notRequired !== undefined
      ? "bg-neutral-light/30 text-neutral-dark ring-neutral-light"
      : canSign
      ? "bg-cyan-50 text-brand-navy ring-brand-cyan"
      : "bg-neutral-light/30 text-neutral-dark ring-neutral-dark/40";

  return (
    <div className={`flex h-full flex-col rounded-xl border-2 p-3 text-sm ${tone}`}>
      <p className={`flex items-center justify-between gap-2 font-bold ${description || notRequired ? "mb-1" : "mb-2"}`}>
        <span>{label}</span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ring-1 ring-inset ${badgeTone}`}>
          {hasSignature ? t("signed") : notRequired !== undefined ? t("notRequired") : canSign ? t("toSign") : t("pending")}
        </span>
      </p>
      {(notRequired ?? description) && <p className="mb-2 text-xs text-neutral-dark">{notRequired ?? description}</p>}
      {signature && (
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL, no optimización */}
          <img
            src={signature.image}
            alt={t("imageAlt", { name: signature.signerName })}
            className="mb-2 h-16 w-full rounded-lg border border-neutral-light bg-white object-contain"
          />
          <p className="text-brand-navy">{t("signedBy", { name: signature.signerName })}</p>
          <p className="text-xs text-neutral-dark">
            {new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-MX", { timeZone: appTimeZone, dateStyle: "short", timeStyle: "short" }).format(new Date(signature.signedAt))}
          </p>
        </div>
      )}
      {canSign && on_confirm && <OfflineSignaturePad label={label} buttonLabel={t("sign")} fullWidth on_confirm={on_confirm} />}
      {!hasSignature && disabled && !readOnly && <p className="text-neutral-dark">{t("notYet")}</p>}
      {hasSignature && !readOnly && on_confirm && resignLabel && (
        <div className="mt-2">
          <OfflineSignaturePad label={label} buttonLabel={resignLabel} variant="secondary" on_confirm={on_confirm} />
        </div>
      )}
    </div>
  );
}
