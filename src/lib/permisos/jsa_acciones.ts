"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  get_jsa_participants,
  get_participant_removed_key,
  jsaMaxParticipants,
  jsaSlug,
} from "@/config/jsa";
import type { WorkPermit } from "@/domain/permisos";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { can_access_permit, can_edit_permit, can_remove_jsa_participants, require_permit_actor } from "./actor";
import { read_permit_area } from "./area";
import { find_jsa_certification_issues, type CertificationIssue } from "./certificaciones_jsa";
import { read_jsa_participants, register_jsa_participants, remove_jsa_participants } from "./ejecutantes";
import { parse_jsa_content, read_form_text } from "./jsa_contenido";
import { create_jsa_record, sign_jsa_record } from "./jsa_servicio";
import { resolve_requester_unit } from "./unidad_solicitante";

const basePath = `/permisos-trabajo/${jsaSlug}`;

/**
 * Aviso previo a crear el JSA: qué colaboradores de contratista no tienen las certificaciones del trabajo.
 * Se llama desde el formulario antes de enviarlo, para mostrar el aviso sin perder lo capturado.
 */
export async function check_jsa_certifications(formData: FormData): Promise<CertificationIssue[]> {
  return find_jsa_certification_issues(formData, await require_permit_actor());
}

export async function create_jsa(formData: FormData): Promise<void> {
  const result = await create_jsa_record(formData, await require_permit_actor());
  if (!result.ok) redirect(`${basePath}/nuevo?error=${result.errorCode}`);
  redirect(`${basePath}/${result.permit.id}`);
}

/**
 * Actualiza un JSA reutilizando el mismo formato de creación. Conserva folio, estado y firmas existentes;
 * los nuevos participantes ocupan posiciones nuevas y solo ellos quedan sin firma.
 */
export async function update_jsa(formData: FormData): Promise<void> {
  const actor = await require_permit_actor();
  const repositories = get_repositories();
  const permitId = read_form_text(formData, "permitId");
  const permit = await repositories.permits.get_by_id(permitId);
  if (!permit || permit.fields.deletedAt || permit.permitTypeSlug !== jsaSlug || !can_access_permit(actor, permit) || !(await can_edit_permit(actor, permit))) {
    redirect(basePath);
  }
  const detailPath = `${basePath}/${permit.id}`;
  const failure = `${basePath}/nuevo?editar=${permit.id}&error=incomplete`;

  const content = parse_jsa_content(formData);
  if (!content.ok) redirect(`${basePath}/nuevo?editar=${permit.id}&error=${content.errorCode}`);
  const submittedCompany = read_form_text(formData, "company");
  // El riesgo residual se vuelve a capturar con los pasos: el anterior no se arrastra a pasos que ya no lo requieren.
  const previousFields = Object.fromEntries(Object.entries(permit.fields).filter(([key]) => !/^step\d+Residual/.test(key)));
  const fields: WorkPermit["fields"] = {
    ...previousFields,
    ...content.fields,
    // La compañía ya guardada se conserva aunque hoy no esté entre las opciones de quien edita.
    company: submittedCompany === String(permit.fields.company ?? "")
      ? submittedCompany
      : await resolve_requester_unit(formData, "company"),
  };
  if (!fields.company) redirect(failure);

  const previousParticipants = await repositories.participants.list_by_permit(permit.id);
  // Las posiciones dadas de baja no se reutilizan: sus datos y firmas se conservan como evidencia.
  const previousParticipantPositions = get_jsa_participants(permit, { includeRemoved: true }).map((row) => row.position);
  const activeParticipantPositions = new Set(get_jsa_participants(permit).map((row) => row.position));
  const requestedRemovals = formData.getAll("removeParticipant").length > 0;
  if (requestedRemovals && !can_remove_jsa_participants(actor)) redirect(`${detailPath}?error=participant_remove_role`);
  const positionsToRemove = [...new Set(
    formData.getAll("removeParticipant").map((value) => Number(value)).filter((position) => activeParticipantPositions.has(position)),
  )];
  const lastPreviousPosition = Math.max(0, ...previousParticipantPositions);
  const hasNewParticipantInput = [...formData.entries()].some(([name, value]) => {
    const match = /^(?:participantStaff|participantEmployee|participant)(\d+)(?:Name|Job|Company)?$/.exec(name);
    return Boolean(match && Number(match[1]) > lastPreviousPosition && typeof value === "string" && value.trim());
  });
  const participants = hasNewParticipantInput
    ? await read_jsa_participants(formData, actor, jsaMaxParticipants)
    : { ok: true as const, providerId: permit.providerId, rows: [] };
  if (!participants.ok) redirect(`${basePath}/nuevo?editar=${permit.id}&error=${participants.errorCode}`);
  if (participants.rows.some((row) => row.position <= lastPreviousPosition)) {
    redirect(`${basePath}/nuevo?editar=${permit.id}&error=participant_invalid`);
  }
  const duplicatesExisting = participants.rows.some((row) => row.link && previousParticipants.some((existing) => {
    if (existing.role !== "participant") return false;
    if (row.link?.kind === "EMPLEADO" && existing.participant.kind === "EMPLEADO") {
      return row.link.employeeNumber === existing.participant.employeeNumber;
    }
    if (row.link?.kind === "EMPLEADO_PROVEEDOR" && existing.participant.kind === "EMPLEADO_PROVEEDOR") {
      return row.link.providerEmployeeId === existing.participant.providerEmployeeId;
    }
    return false;
  }));
  if (duplicatesExisting) redirect(`${basePath}/nuevo?editar=${permit.id}&error=participant_invalid`);
  // Debe quedar al menos un participante vigente después de las bajas y las altas.
  if (activeParticipantPositions.size - positionsToRemove.length + participants.rows.length < 1) {
    redirect(`${basePath}/nuevo?editar=${permit.id}&error=participant_required`);
  }
  const certificationForm = new FormData();
  for (const [name, value] of formData.entries()) {
    if (typeof value === "string") certificationForm.append(name, value);
  }
  if (permit.providerId && !certificationForm.has("providerId")) certificationForm.set("providerId", permit.providerId);
  for (const linked of previousParticipants) {
    if (linked.role !== "participant" || linked.participant.kind !== "EMPLEADO_PROVEEDOR" || positionsToRemove.includes(linked.position)) continue;
    certificationForm.set(`participantStaff${linked.position}`, String(linked.participant.providerEmployeeId));
  }
  certificationForm.set("participantCount", String(Math.max(
    jsaMaxParticipants,
    ...previousParticipantPositions,
    ...participants.rows.map((row) => row.position),
  )));
  if (participants.rows.length > 0 && (await find_jsa_certification_issues(certificationForm, actor)).length > 0) {
    redirect(`${basePath}/nuevo?editar=${permit.id}&error=certifications`);
  }

  for (const row of participants.rows) {
    fields[`participant${row.position}Name`] = row.name;
    fields[`participant${row.position}Job`] = row.job;
    fields[`participant${row.position}Company`] = row.company;
  }
  const participantCount = Math.max(jsaMaxParticipants, ...previousParticipantPositions, ...participants.rows.map((row) => row.position));
  if (participantCount > 100) redirect(failure);
  fields.participantCount = participantCount;
  const now = new Date().toISOString();
  for (const position of positionsToRemove) fields[get_participant_removed_key(position)] = now;

  const selectedArea = await read_permit_area(formData);
  if (!selectedArea) redirect(failure);
  await repositories.permits.save({
    ...permit,
    providerId: participants.rows.length > 0 ? (participants.providerId ?? permit.providerId) : permit.providerId,
    area: selectedArea.area,
    fields,
    // No se modifica el estado ni se eliminan firmas: un JSA autorizado sigue autorizado.
    signatures: permit.signatures,
    updatedAt: now,
    updatedBy: actor.actorId,
  });
  // Baja lógica en el registro de participantes ligados (queda auditada); la firma ya registrada se conserva.
  await remove_jsa_participants(permit.id, positionsToRemove, actor);
  await register_jsa_participants(permit.id, participants, actor);
  await repositories.audit.append_event({
    entityType: "permisos_trabajo",
    entityId: permit.id,
    action: "actualizar",
    actorType: actor.actorType,
    actorId: actor.actorId,
    occurredAt: now,
    details: {
      event: "edit_jsa",
      addedParticipants: participants.rows.map((row) => row.position).join(","),
      removedParticipants: positionsToRemove.join(","),
    },
  });
  revalidatePath(detailPath);
  redirect(detailPath);
}

/** Firma de aprobación (responsable del trabajo, del área, HSE) o de un participante. */
export async function sign_jsa(formData: FormData): Promise<void> {
  const result = await sign_jsa_record(
    read_form_text(formData, "permitId"),
    read_form_text(formData, "key"),
    read_form_text(formData, "signatureImage"),
    await require_permit_actor(),
  );
  if (!result.ok && result.target === "list") redirect(basePath);
  const detailPath = `${basePath}/${result.ok ? result.permit.id : result.permitId}`;
  if (!result.ok) redirect(result.errorCode ? `${detailPath}?error=${result.errorCode}` : detailPath);
  revalidatePath(detailPath);
  redirect(detailPath);
}
