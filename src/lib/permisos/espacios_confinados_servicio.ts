import { checklistAnswerLabels } from "@/config/trabajos_calientes";
import { confinedChecklistIds, confinedGases, confinedMaxExecutors, confinedRiskCategories, confinedSlug, get_confined_check_field, get_reading_field, is_reading_out_of_limits } from "@/config/espacios_confinados";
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

function read_number(formData: FormData, name: string): number | null {
  const text = read_text(formData, name);
  if (!text) return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : null;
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

export async function create_confined_record(formData: FormData, actor: PermitActor, offline?: OfflineCreateOptions): Promise<CreateResult> {
  const employeeNumber = actor.actorId;
  const repositories = get_repositories();
  
  const fields: WorkPermit["fields"] = {
    // Lo elegido en el selector si es una opción permitida; si no, el de su perfil.
    company: await resolve_requester_unit(formData, "company"),
    date: read_text(formData, "date"),
    workArea: read_text(formData, "workArea"),
    task: read_text(formData, "task"),
    spaceNumber: read_text(formData, "spaceNumber"),
    riskType: read_text(formData, "riskType"),
    location: read_text(formData, "location"),
    position: read_text(formData, "position"),
    emergencyContact: read_text(formData, "emergencyContact"),
    emergencyPhone: read_text(formData, "emergencyPhone"),
    startTime: read_text(formData, "startTime"),
    endTime: read_text(formData, "endTime"),
    monitoringMode: read_text(formData, "monitoringMode"),
  };
  if (Object.values(fields).some((value) => !value)) return { ok: false, errorCode: "incomplete" };
  if (fields.riskType !== "I" && fields.riskType !== "II") return { ok: false, errorCode: "incomplete" };
  if (fields.monitoringMode !== "permanent" && fields.monitoringMode !== "periodic") {
    return { ok: false, errorCode: "incomplete" };
  }

  if (fields.monitoringMode === "periodic") {
    const frequency = read_number(formData, "monitoringFrequency");
    if (frequency === null || frequency === 0) return { ok: false, errorCode: "incomplete" };
    fields.monitoringFrequency = frequency;
  }

  const executors = await read_executors(formData, actor, confinedSlug, confinedMaxExecutors);
  if (!executors.ok) return { ok: false, errorCode: executors.errorCode };
  executors.names.forEach((name, index) => {
    fields[`executor${index + 1}`] = name;
  });
  const executorCount = executors.names.filter(Boolean).length;
  const submittedExecutorCount = Number(read_text(formData, "executorCount"));
  fields.executorCount = Number.isInteger(submittedExecutorCount) && submittedExecutorCount >= 6
    ? Math.min(submittedExecutorCount, 100)
    : 6;
  if (executorCount === 0) return { ok: false, errorCode: "incomplete" };

  // Cada categoría de riesgo requiere al menos una opción ("No aplica" incluida).
  for (const category of confinedRiskCategories) {
    const validSlugs: string[] = category.items.map((item) => item.slug);
    const selected = formData
      .getAll(category.key)
      .filter((value): value is string => typeof value === "string")
      .filter((value) => validSlugs.includes(value));
    if (selected.length === 0) return { ok: false, errorCode: "incomplete" };
    fields[category.key] = selected.join(",");
  }

  const validAnswers: string[] = Object.keys(checklistAnswerLabels);
  for (const id of confinedChecklistIds) {
    const answer = read_text(formData, get_confined_check_field(id));
    if (!validAnswers.includes(answer)) return { ok: false, errorCode: "incomplete" };
    fields[get_confined_check_field(id)] = answer;
  }
  fields.otherEquipment1 = read_text(formData, "otherEquipment1");
  fields.otherEquipment2 = read_text(formData, "otherEquipment2");

  if (fields[get_confined_check_field("q8")] === "yes") {
    const airChanges = read_number(formData, "airChanges");
    const ventilationTime = read_text(formData, "ventilationTime");
    if (airChanges === null || !ventilationTime) return { ok: false, errorCode: "incomplete" };
    fields.ventilationTime = ventilationTime;
    fields.airChanges = airChanges;
  }

  // Lectura inicial de la atmósfera (obligatoria antes de autorizar la entrada).
  const now = new Date().toISOString();
  for (const gas of confinedGases) {
    const value = read_number(formData, `initial_${gas.key}`);
    if (value === null) return { ok: false, errorCode: "incomplete" };
    fields[get_reading_field(1, gas.key)] = value;
  }
  fields.reading1At = now;
  fields.reading1By = employeeNumber;

  const selectedArea = await read_permit_area(formData);
  if (!selectedArea) return { ok: false, errorCode: "incomplete" };
  const existingCount = await repositories.permits.count_by_type(confinedSlug);
  const year = new Date().getFullYear();
  fields.folio = `EC-${year}-${String(existingCount + 1).padStart(4, "0")}`;
  const selfApproval = apply_self_approval(confinedSlug, fields, actor);

  const permit = await repositories.permits.save({
    id: crypto.randomUUID(),
    permitTypeSlug: confinedSlug,
    status: "submitted",
    requestedByEmployeeNumber: actor.actorType === "EMPLEADO" ? employeeNumber : "",
    requestedByProviderUserId: actor.providerUserId,
    providerId: executors.providerId,
    area: selectedArea.area,
    signatures: [],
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
    initialReadingOutOfLimits: is_reading_out_of_limits(permit, 1),
  });
  notify_permit_created(permit, employeeNumber);
  return { ok: true, permit };
}
