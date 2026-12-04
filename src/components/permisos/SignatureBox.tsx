import type { ReactNode } from "react";
import { BlockedSignatureNotice } from "@/components/permisos/BlockedSignatureNotice";
import { SignatureModal } from "@/components/permisos/SignatureModal";
import type { WorkPermit } from "@/domain/permisos";
import { is_next_approval_signature } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { get_employee_full_name } from "@/lib/data/identidad";
import { get_session } from "@/lib/auth/sesion";
import {
  get_provider_only_message,
  get_requester_provider_name,
  is_provider_only_signature,
} from "@/lib/permisos/firma_proveedor";

export function format_date_time(iso: string): string {
  return new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
}

interface SignatureBoxProps {
  permit: WorkPermit;
  signatureKey: string;
  label: string;
  /** Texto de apoyo que se muestra dentro del recuadro, debajo del título. */
  description?: string;
  canSign: boolean;
  /** Deshabilita una firma que no es necesaria para este permiso. */
  disabled?: boolean;
  action: (formData: FormData) => Promise<void>;
  buttonLabel?: string;
  /** Campos extra que se piden dentro del modal al firmar. */
  modalFields?: ReactNode;
  /** Si se indica, al intentar firmar antes de tiempo se abre un modal con este mensaje. */
  blockedMessage?: string;
}

/** Recuadro de firma: muestra la firma registrada o el botón que abre el modal. El estado va en texto y símbolo, no solo en color. */
export async function SignatureBox({
  permit,
  signatureKey,
  label,
  description,
  canSign,
  disabled = false,
  action,
  buttonLabel,
  modalFields,
  blockedMessage,
}: SignatureBoxProps) {
  const signature = permit.signatures.find((item) => item.key === signatureKey);
  const hasSignature = Boolean(signature);
  const legacyEmployee = signature && !signature.employeeName && !signature.employeeNumber.startsWith("P-")
    ? await get_repositories().employees.find_by_number(signature.employeeNumber)
    : null;
  const signerName = signature?.employeeName
    ?? (legacyEmployee ? get_employee_full_name(legacyEmployee) : signature?.employeeNumber);
  const canSignInOrder = is_next_approval_signature(permit, signatureKey);
  // Permiso solicitado por un proveedor: un empleado TFS no firma como responsable de la tarea.
  const isReservedForProvider = !hasSignature && !disabled && is_provider_only_signature(permit, signatureKey)
    && (await get_session())?.kind === "EMPLEADO";
  const reservedProviderName = isReservedForProvider ? await get_requester_provider_name(permit) : null;
  const effectiveCanSign = canSign && canSignInOrder && !disabled && !isReservedForProvider;
  const tone = hasSignature
    ? "border-brand-green bg-green-50/50"
    : disabled
      ? "border-dashed border-neutral-light bg-neutral-light/20 opacity-70"
      : effectiveCanSign
        ? "border-brand-cyan bg-cyan-50/50"
        : "border-dashed border-neutral-dark/50 bg-white";

  return (
    <div className={`flex h-full flex-col rounded-xl border-2 p-3 text-sm ${tone}`}>
      <p className={`flex items-center justify-between gap-2 font-bold ${description ? "mb-1" : "mb-2"}`}>
        <span>{label}</span>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs ring-1 ring-inset ${
            hasSignature
              ? "bg-green-50 text-green-900 ring-brand-green"
              : disabled
                ? "bg-neutral-light/30 text-neutral-dark ring-neutral-light"
                : effectiveCanSign
                  ? "bg-cyan-50 text-brand-navy ring-brand-cyan"
                  : "bg-neutral-light/30 text-neutral-dark ring-neutral-dark/40"
          }`}
        >
          {hasSignature ? "✓ Firmado" : disabled ? "No requerida" : effectiveCanSign ? "Por firmar" : "Pendiente"}
        </span>
      </p>
      {description && <p className="mb-2 text-xs text-neutral-dark">{description}</p>}
      {signature && (
        <div>
          {signature.image && (
            // eslint-disable-next-line @next/next/no-img-element -- data URL, no optimización
            <img
              src={signature.image}
              alt={`Firma de ${signerName ?? signature.employeeNumber}`}
              className="mb-2 h-16 w-full rounded-lg border border-neutral-light bg-white object-contain"
            />
          )}
          <p className="text-brand-navy">Firmado por {signerName}</p>
          <p className="text-xs text-neutral-dark">{format_date_time(signature.signedAt)}</p>
        </div>
      )}
      {isReservedForProvider ? (
        <>
          <p className="mb-2 text-neutral-dark">
            Firma reservada a un colaborador de {reservedProviderName ?? "el proveedor"}.
          </p>
          <BlockedSignatureNotice
            label={label}
            title="Firma reservada al proveedor"
            message={get_provider_only_message(reservedProviderName)}
          />
        </>
      ) : effectiveCanSign && !hasSignature ? (
        <SignatureModal
          action={action}
          permitId={permit.id}
          signatureKey={signatureKey}
          label={label}
          buttonLabel={buttonLabel}
        >
          {modalFields}
        </SignatureModal>
      ) : !hasSignature && disabled ? (
        <p className="text-neutral-dark">Esta firma no es necesaria para autorizar el permiso.</p>
      ) : !hasSignature && !effectiveCanSign ? (
        <>
          <p className={`text-neutral-dark ${blockedMessage ? "mb-2" : ""}`}>Aún no se puede firmar.</p>
          {blockedMessage && <BlockedSignatureNotice label={label} message={blockedMessage} />}
        </>
      ) : null}
    </div>
  );
}
