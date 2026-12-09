"use client";

import { useRef, useState, type PointerEvent } from "react";
import { useTranslations } from "use-intl";
import { primaryButtonClass, secondaryButtonClass } from "@/components/administracion/estilos";

interface OfflineSignaturePadProps {
  /** Quién firma (se muestra en el modal). */
  label: string;
  buttonLabel: string;
  /** Deshabilita el botón (p. ej. mientras faltan firmas previas). */
  disabled?: boolean;
  /** Recibe el trazo como data URL PNG; si lanza, el modal sigue abierto. */
  on_confirm: (image: string) => Promise<void>;
  /** Botón a todo el ancho del recuadro, como en línea. */
  fullWidth?: boolean;
  /** `secondary`: botón discreto (volver a firmar). */
  variant?: "primary" | "secondary";
}

/** Botón "Firmar" con un lienzo que no depende del servidor: entrega la imagen a quien lo usa. */
export function OfflineSignaturePad({ label, buttonLabel, disabled = false, on_confirm, fullWidth = false, variant = "primary" }: OfflineSignaturePadProps) {
  const t = useTranslations("signature");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawing = useRef(false);
  const [hasStrokes, set_has_strokes] = useState(false);
  const [saving, set_saving] = useState(false);

  const get_context = () => canvasRef.current?.getContext("2d") ?? null;

  const get_point = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) * canvas.width) / rect.width, y: ((event.clientY - rect.top) * canvas.height) / rect.height };
  };

  const clear_canvas = () => {
    const canvas = canvasRef.current;
    get_context()?.clearRect(0, 0, canvas?.width ?? 0, canvas?.height ?? 0);
    set_has_strokes(false);
  };

  const open_modal = () => {
    clear_canvas();
    dialogRef.current?.showModal();
  };

  const handle_down = (event: PointerEvent<HTMLCanvasElement>) => {
    const context = get_context();
    if (!context) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const { x, y } = get_point(event);
    context.lineWidth = 3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#19243e";
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 0.01, y + 0.01);
    context.stroke();
    isDrawing.current = true;
    set_has_strokes(true);
  };

  const handle_move = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing.current) return;
    const context = get_context();
    if (!context) return;
    const { x, y } = get_point(event);
    context.lineTo(x, y);
    context.stroke();
  };

  const handle_up = () => {
    isDrawing.current = false;
  };

  const confirm = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    set_saving(true);
    try {
      await on_confirm(canvas.toDataURL("image/png"));
      dialogRef.current?.close();
    } finally {
      set_saving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={open_modal}
        disabled={disabled}
        className={`inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-10 ${fullWidth ? "w-full" : ""} ${
          variant === "secondary" ? "border border-neutral-dark/40 bg-white text-brand-navy hover:bg-neutral-light/30" : "bg-brand-navy text-white hover:bg-brand-navy-alt"
        }`}
      >
        {buttonLabel}
      </button>
      <dialog ref={dialogRef} className="m-auto w-[min(92vw,34rem)] rounded-2xl p-0 shadow-xl backdrop:bg-black/50">
        <div className="p-5">
          <h2 className="mb-1 text-2xl uppercase">{t("modalTitle")}</h2>
          <p className="mb-3 text-sm text-neutral-dark">{label}</p>
          <canvas
            ref={canvasRef}
            width={600}
            height={240}
            onPointerDown={handle_down}
            onPointerMove={handle_move}
            onPointerUp={handle_up}
            onPointerCancel={handle_up}
            className="w-full touch-none rounded-lg border-2 border-dashed border-neutral-dark/60 bg-white"
            aria-label={t("canvasLabel")}
          />
          <p className="mt-1 text-xs text-neutral-dark">{t("canvasHint")}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={clear_canvas} className={secondaryButtonClass}>
              {t("clear")}
            </button>
            <button type="button" onClick={() => dialogRef.current?.close()} className={secondaryButtonClass}>
              {t("cancel")}
            </button>
            <button type="button" onClick={confirm} disabled={!hasStrokes || saving} className={primaryButtonClass}>
              {saving ? t("signing") : t("confirm")}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
