import { after } from "next/server";
import {
  get_next_signatures,
  get_pending_signatures,
  is_notifiable_permit_type,
  type ExpectedSignature,
} from "@/config/notificaciones";
import type { WorkPermit } from "@/domain/permisos";
import { map_in_batches } from "@/lib/lotes";
import { log_server_event } from "@/lib/registro/registro_servidor";
import { get_provider_requester, resolve_signature_recipients } from "./destinatarios";
import { send_push } from "./envio";
import { describe_permit, describe_progress, get_folio, name_signature } from "./textos";

/** Primer aviso a cada persona que puede firmar ya los pasos indicados. */
async function notify_pending(permit: WorkPermit, signatures: ExpectedSignature[], excludeIds: string[]): Promise<void> {
  for (const signature of signatures) {
    const recipients = await resolve_signature_recipients(permit, signature, excludeIds);
    // Cada envío hace varias consultas: por lotes, para no quitarle el pool a quienes están usando la app.
    await map_in_batches(recipients, (recipient) =>
      send_push(permit, recipient, {
        kind: "PENDIENTE",
        signatureKey: signature.key,
        compose: (t) => ({
          title: t("pushMessages.pendingTitle"),
          body: t("pushMessages.pendingBody", { permit: describe_permit(t, permit), signature: name_signature(t, permit, signature) }),
        }),
      }),
    );
  }
}

/** Avance al usuario de proveedor que solicitó el permiso: quién firmó y quién falta, o el resultado. */
async function notify_requester_progress(
  previous: WorkPermit,
  updated: WorkPermit,
  signedKey: string,
  actorId: string,
): Promise<void> {
  const requester = get_provider_requester(updated);
  if (!requester || requester.id === actorId) return;
  const pending = get_pending_signatures(updated);

  if (updated.status !== previous.status && (updated.status === "approved" || updated.status === "closed")) {
    const status = updated.status;
    await send_push(updated, requester, {
      kind: "RESULTADO",
      signatureKey: null,
      compose: (t) => ({
        title: t("pushMessages.resultTitle", { folio: get_folio(t, updated), status }),
        body: describe_progress(t, updated, signedKey, pending),
      }),
    });
    return;
  }

  await send_push(updated, requester, {
    kind: "AVANCE",
    signatureKey: null,
    compose: (t) => ({
      title: t("pushMessages.progressTitle", { folio: get_folio(t, updated) }),
      body: describe_progress(t, updated, signedKey, pending),
    }),
  });
}

/** Corre el aviso después de responder (no retrasa ni rompe la acción del usuario). */
function run_after(work: () => Promise<void>, context: Record<string, string>): void {
  after(async () => {
    try {
      await work();
    } catch (error) {
      await log_server_event("ERROR", "notificaciones", "No se pudieron enviar los avisos de firma", {
        error,
        context,
      });
    }
  });
}

/** Al crear un permiso: avisa a quienes deben firmar. `actorId` es quien lo creó (no se le avisa). */
export function notify_permit_created(permit: WorkPermit, actorId: string): void {
  if (!is_notifiable_permit_type(permit.permitTypeSlug)) return;
  run_after(() => notify_pending(permit, get_next_signatures(permit), [actorId]), { permiso: permit.id });
}

/**
 * Tras una firma: avisa a quienes ahora pueden firmar y antes no (el siguiente de la secuencia o los de la
 * nueva etapa); al usuario de proveedor solicitante le avisa de cada firma de autorización y del resultado.
 */
export function notify_permit_signed(previous: WorkPermit, updated: WorkPermit, signedKey: string, actorId: string): void {
  if (!is_notifiable_permit_type(updated.permitTypeSlug)) return;
  run_after(
    async () => {
      const alreadyNext = new Set(get_next_signatures(previous).map((item) => item.key));
      const newlyNext = get_next_signatures(updated).filter((item) => !alreadyNext.has(item.key));
      await notify_pending(updated, newlyNext, [actorId]);
      const wasExpected = get_pending_signatures(previous).some((item) => item.key === signedKey);
      if (wasExpected) await notify_requester_progress(previous, updated, signedKey, actorId);
    },
    { permiso: updated.id, firma: signedKey },
  );
}
