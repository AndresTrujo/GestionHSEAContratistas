import {
  get_next_signatures,
  notifiablePermitTypeSlugs,
  notifiableStatuses,
  reminderMaxAgeDays,
  reminderTickMinutes,
} from "@/config/notificaciones";
import type { NotificationLogEntry } from "@/domain/notificaciones";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { log_server_event } from "@/lib/registro/registro_servidor";
import { create_recipient_sources, resolve_signature_recipients } from "./destinatarios";
import { get_vapid_config, send_push } from "./envio";
import { describe_permit, name_signature } from "./textos";
import { decide_reminder, is_within_reminder_window } from "./reglas";

const leaseName = "recordatorios_firma";
/** El candado dura menos que el intervalo: si una instancia muere, otra toma la siguiente vuelta. */
const leaseSeconds = reminderTickMinutes * 60 - 30;
const lookbackMinutes = reminderMaxAgeDays * 24 * 60;

const globalReminders = globalThis as typeof globalThis & {
  reminderTimer?: ReturnType<typeof setInterval>;
  reminderRunning?: boolean;
  reminderInstanceId?: string;
};

function get_instance_id(): string {
  // En Azure App Service cada instancia trae su id; en local basta uno por proceso.
  return (globalReminders.reminderInstanceId ??= process.env.WEBSITE_INSTANCE_ID || crypto.randomUUID());
}

/**
 * Una vuelta: para cada permiso, recuerda la firma que sigue a quienes ya se les avisó y siguen pudiendo
 * firmar, con el ritmo y el horario de `decide_reminder`.
 */
export async function run_reminder_tick(now: Date = new Date()): Promise<number> {
  if (!is_within_reminder_window(now)) return 0;
  const repositories = get_repositories();
  const permits = await repositories.permits.list_active({
    permitTypeSlugs: notifiablePermitTypeSlugs,
    statuses: notifiableStatuses,
    updatedSince: new Date(now.getTime() - lookbackMinutes * 60_000).toISOString(),
  });

  let sent = 0;
  const sources = create_recipient_sources();
  const candidates = permits
    .map((permit) => ({ permit, pending: get_next_signatures(permit) }))
    .filter((item) => item.pending.length > 0);
  // Bitácora de todos los permisos de la vuelta en una sola consulta.
  const logByPermit = new Map<string, NotificationLogEntry[]>();
  for (const entry of await repositories.notifications.list_log_by_permits(candidates.map((item) => item.permit.id))) {
    const entries = logByPermit.get(entry.permitId);
    if (entries) entries.push(entry);
    else logByPermit.set(entry.permitId, [entry]);
  }
  for (const { permit, pending } of candidates) {
    const log = logByPermit.get(permit.id) ?? [];
    if (log.length === 0) continue;

    for (const signature of pending) {
      const entries = log.filter((entry) => entry.signatureKey === signature.key);
      if (entries.length === 0) continue;
      // Solo a quienes siguen pudiendo firmar (no perdieron el rol ni firmaron otro paso).
      const recipients = await resolve_signature_recipients(permit, signature, [], true, sources);
      for (const recipient of recipients) {
        const own: NotificationLogEntry[] = entries.filter(
          (entry) => entry.recipient.kind === recipient.kind && entry.recipient.id === recipient.id,
        );
        const decision = decide_reminder(own, now);
        if (!decision.due) continue;
        await send_push(permit, recipient, {
          kind: "RECORDATORIO",
          signatureKey: signature.key,
          compose: (t) => ({
            title: t("pushMessages.reminderTitle", { number: decision.reminderNumber }),
            body: t("pushMessages.reminderBody", { permit: describe_permit(t, permit), signature: name_signature(t, permit, signature) }),
          }),
        });
        sent += 1;
      }
    }
  }
  return sent;
}

async function run_guarded_tick(): Promise<void> {
  if (globalReminders.reminderRunning) return;
  globalReminders.reminderRunning = true;
  try {
    const acquired = await get_repositories().notifications.try_acquire_lease(leaseName, get_instance_id(), leaseSeconds);
    if (acquired) await run_reminder_tick();
  } catch (error) {
    await log_server_event("ERROR", "notificaciones", "Falló la revisión de recordatorios de firma", { error });
  } finally {
    globalReminders.reminderRunning = false;
  }
}

/** Arranca la revisión periódica (una sola vez por proceso). Sin llaves VAPID no hace nada. */
export function start_reminder_loop(): void {
  if (globalReminders.reminderTimer) return;
  if (!get_vapid_config()) {
    console.warn("[notificaciones] Sin llaves VAPID: los recordatorios de firma no se activan");
    return;
  }
  const timer = setInterval(() => void run_guarded_tick(), reminderTickMinutes * 60_000);
  // No impide que el proceso termine.
  timer.unref?.();
  globalReminders.reminderTimer = timer;
}
