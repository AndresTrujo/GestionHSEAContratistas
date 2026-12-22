import { heightsAnswerLabels, heightsPpeOptions, get_heights_checklist_field, heightsChecklistItems, heightsMaxExecutors, heightsSlug } from "@/config/trabajos_alturas";
import type { AuditAction } from "@/domain/auditoria";
import type { WorkPermit } from "@/domain/permisos";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { notify_permit_created } from "@/lib/notificaciones/avisos";
import { get_actor_type, type PermitActor } from "./actor";
import { apply_self_approval } from "./autoaprobacion";
import { read_permit_area } from "./area";
import { read_executors, register_executor_participants } from "./ejecutantes";
import { resolve_requester_unit } from "./unidad_solicitante";
import { offline_audit_details, to_offline_info, type OfflineCreateOptions } from "./captura_sin_conexion";


function read_text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

async function append_audit(
  permitId: string,
  action: AuditAction,
  actor: string,
  details: Record<string, string | number | boolean | null>,
): Promise<void> {
  await get_repositories().audit.append_event({
    entityType: "permisos_trabajo",
    entityId: permitId,
    action,
    actorType: get_actor_type(actor),
    actorId: actor,
    occurredAt: new Date().toISOString(),
    details,
  });
}

export type CreateResult = { ok: true; permit: WorkPermit } | { ok: false; errorCode: string };

export async function create_heights_record(formData: FormData, actor: PermitActor, offline?: OfflineCreateOptions): Promise<CreateResult> {
  const employeeNumber = actor.actorId;
  const repositories = get_repositories();

  const fields: WorkPermit["fields"] = {
    // Lo elegido en el selector si es una opción permitida; si no, el de su perfil.
    department: await resolve_requester_unit(formData, "department"),
    date: read_text(formData, "date"),
    workArea: read_text(formData, "workArea"),
    description: read_text(formData, "description"),
    startTime: read_text(formData, "startTime"),
    endTime: read_text(formData, "endTime"),
  };
  const requiredFields = Object.keys(fields);
  const hasMissingField = requiredFields.some((name) => !fields[name]);

  const executors = await read_executors(formData, actor, heightsSlug, heightsMaxExecutors);
  if (!executors.ok) return { ok: false, errorCode: executors.errorCode };
  executors.names.forEach((name, index) => {
    fields[`executor${index + 1}`] = name;
  });
  const executorCount = executors.names.filter(Boolean).length;
  const submittedExecutorCount = Number(read_text(formData, "executorCount"));
  fields.executorCount = Number.isInteger(submittedExecutorCount) && submittedExecutorCount >= 6
    ? Math.min(submittedExecutorCount, 100)
    : 6;

  const validAnswers: string[] = Object.keys(heightsAnswerLabels);
  let isChecklistComplete = true;
  for (const item of heightsChecklistItems) {
    const fieldName = get_heights_checklist_field(item.id);
    const answer = read_text(formData, fieldName);
    if (!validAnswers.includes(answer)) isChecklistComplete = false;
    fields[fieldName] = answer;
  }

  // Equipo de protección personal requerido (pregunta 2).
  const validPpe: string[] = heightsPpeOptions.map((option) => option.slug);
  fields.ppe = formData
    .getAll("ppe")
    .filter((value): value is string => typeof value === "string")
    .filter((value) => validPpe.includes(value))
    .join(",");
  fields.ppeOther = read_text(formData, "ppeOther");

  if (hasMissingField || executorCount === 0 || !isChecklistComplete) {
    return { ok: false, errorCode: "incomplete" };
  }

  const selectedArea = await read_permit_area(formData);
  if (!selectedArea) return { ok: false, errorCode: "incomplete" };
  const existingCount = await repositories.permits.count_by_type(heightsSlug);
  const year = new Date().getFullYear();
  fields.folio = `TA-${year}-${String(existingCount + 1).padStart(4, "0")}`;
  const selfApproval = apply_self_approval(heightsSlug, fields, actor);

  const now = new Date().toISOString();
  const permit = await repositories.permits.save({
    id: crypto.randomUUID(),
    permitTypeSlug: heightsSlug,
    status: "submitted",
    requestedByEmployeeNumber: actor.actorType === "EMPLEADO" ? employeeNumber : "",
    requestedByProviderUserId: actor.providerUserId,
    providerId: executors.providerId,
    area: selectedArea.area,
    signatures: [
      { key: "requester", employeeNumber, signedAt: now, image: null },
    ],
    fields,
    createdAt: now,
    createdBy: employeeNumber,
    updatedAt: now,
    updatedBy: employeeNumber,
    ...(offline ? { offline: to_offline_info(offline, now) } : {}),
  });

  await register_executor_participants(permit.id, executors, actor);
  await append_audit(permit.id, "crear", employeeNumber, {
    ...(offline ? offline_audit_details(offline, now) : {}),
    folio: String(fields.folio),
    selfApprovalFise: selfApproval,
  });
  notify_permit_created(permit, employeeNumber);
  return { ok: true, permit };
}
