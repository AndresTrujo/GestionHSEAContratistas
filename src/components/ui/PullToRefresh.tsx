"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "use-intl";

/** Avance del indicador (px, ya con resistencia) que dispara la recarga, y su tope. */
const triggerPull = 36;
const maxPull = 110;

/**
 * Jalar para recargar: al estar arriba del todo en una pantalla táctil, arrastrar hacia abajo vuelve a pedir los
 * datos del servidor (`router.refresh()`) sin perder filtros ni la posición. Solo muestra un indicador; no envuelve
 * contenido, así que basta con colocarlo una vez en la pantalla.
 */
export function PullToRefresh() {
  const t = useTranslations("common.pullToRefresh");
  const router = useRouter();
  const [isPending, start_transition] = useTransition();
  const [distance, set_distance] = useState(0);
  const startY = useRef<number | null>(null);
  const pulled = useRef(0);

  useEffect(() => {
    // Evita que el navegador haga su propia recarga o rebote y se encime con el indicador.
    const root = document.documentElement;
    const previous = root.style.overscrollBehaviorY;
    root.style.overscrollBehaviorY = "contain";

    const is_blocked = (target: EventTarget | null) =>
      document.querySelector("dialog[open]") !== null || (target instanceof Element && target.closest("input, textarea, select, canvas") !== null);

    const handle_start = (event: TouchEvent) => {
      startY.current = window.scrollY <= 0 && !is_blocked(event.target) ? event.touches[0]?.clientY ?? null : null;
      pulled.current = 0;
    };
    const handle_move = (event: TouchEvent) => {
      if (startY.current === null) return;
      const touchY = event.touches[0]?.clientY ?? startY.current;
      const delta = touchY - startY.current;
      if (delta <= 0 || window.scrollY > 0) {
        pulled.current = 0;
        set_distance(0);
        return;
      }
      // Resistencia: cuanto más se jala, menos avanza el indicador.
      pulled.current = Math.min(maxPull, delta * 0.5);
      set_distance(pulled.current);
    };
    const handle_end = () => {
      const shouldRefresh = pulled.current >= triggerPull;
      startY.current = null;
      pulled.current = 0;
      set_distance(0);
      if (shouldRefresh) start_transition(() => router.refresh());
    };

    window.addEventListener("touchstart", handle_start, { passive: true });
    window.addEventListener("touchmove", handle_move, { passive: true });
    window.addEventListener("touchend", handle_end);
    window.addEventListener("touchcancel", handle_end);
    return () => {
      root.style.overscrollBehaviorY = previous;
      window.removeEventListener("touchstart", handle_start);
      window.removeEventListener("touchmove", handle_move);
      window.removeEventListener("touchend", handle_end);
      window.removeEventListener("touchcancel", handle_end);
    };
  }, [router]);

  const ready = distance >= triggerPull;
  const visible = isPending || distance > 0;
  const offset = isPending ? 16 : Math.max(0, distance - 28);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center motion-safe:transition-transform"
      style={{ transform: `translateY(${offset}px)`, opacity: visible ? 1 : 0 }}
    >
      {visible && (
        <span className="flex items-center gap-2 rounded-full border border-neutral-light bg-white px-4 py-2 text-sm font-bold text-brand-navy shadow-md">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className={`h-4 w-4 ${isPending ? "motion-safe:animate-spin" : ""}`}
            style={isPending ? undefined : { transform: `rotate(${Math.min(180, (distance / triggerPull) * 180)}deg)` }}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {isPending ? <path d="M21 12a9 9 0 1 1-3-6.7" /> : <path d="M12 5v14m0 0-5-5m5 5 5-5" />}
          </svg>
          {isPending ? t("refreshing") : ready ? t("release") : t("pull")}
        </span>
      )}
    </div>
  );
}
