"use client";

import { useRef } from "react";
import { useTranslations } from "use-intl";
import { secondaryButtonClass } from "@/components/administracion/estilos";

interface BlockedSignatureNoticeProps {
  label: string;
  message: string;
  title?: string;
}

/** Botón de firma deshabilitado que, al intentar usarlo, abre un modal explicando por qué no se puede firmar. */
export function BlockedSignatureNotice({ label, message, title }: BlockedSignatureNoticeProps) {
  const t = useTranslations("signature");
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => dialogRef.current?.showModal()}
        className="inline-flex min-h-11 w-full cursor-not-allowed items-center justify-center rounded-lg bg-neutral-light/60 px-3 text-sm font-bold text-neutral-dark transition sm:min-h-10"
      >
        {t("sign")}
      </button>

      <dialog ref={dialogRef} className="m-auto w-[min(92vw,26rem)] rounded-2xl p-0 shadow-xl backdrop:bg-black/50">
        <div className="p-5">
          <h2 className="mb-1 text-2xl uppercase">{title ?? t("blockedTitle")}</h2>
          <p className="mb-3 text-sm font-bold text-brand-navy">{label}</p>
          <p className="text-sm text-neutral-dark">{message}</p>
          <div className="mt-4 flex justify-end">
            <button type="button" autoFocus onClick={() => dialogRef.current?.close()} className={secondaryButtonClass}>
              {t("understood")}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
