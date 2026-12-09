import { jsaMaxParticipants } from "@/config/jsa";
import type { PermitSignature, WorkPermit } from "@/domain/permisos";
import { build_jsa_pdf_with_template } from "@/lib/permisos/jsa_pdf";
import { parse_jsa_content } from "@/lib/permisos/jsa_contenido";
import { entries_to_form_data } from "@/lib/sin_conexion/entradas";
import type { OfflinePackage } from "@/lib/sin_conexion/tipos";
import type { OfflineCapture } from "./estados";
import { load_jsa_template } from "./preparar";

export interface OfflineJsaView {
  permit: WorkPermit;
  /** Nombre del área elegida (departamento y, si hay, subdepartamento). */
  areaName: string;
}

/**
 * Arma, con el contenido y las firmas guardados en el dispositivo, el mismo permiso que el servidor creará al
 * sincronizar: participantes ligados a su registro (del paquete descargado), firmas recabadas y folio provisional.
 * Devuelve null si el contenido ya no es válido.
 */
export function build_offline_jsa_view(capture: OfflineCapture, offlinePackage: OfflinePackage): OfflineJsaView | null {
  const formData = entries_to_form_data(capture.entries);
  // Las capturas guardadas antes de exigir el riesgo residual se siguen mostrando; al sincronizar se validan.
  const parsed = parse_jsa_content(formData, { allowUnmitigated: true });
  if (!parsed.ok) return null;
  const read = (name: string): string => String(formData.get(name) ?? "").trim();

  const fields: WorkPermit["fields"] = { ...parsed.fields, company: read("company") || offlinePackage.requesterUnit.value };
  const providerId = Number(read("providerId"));
  const provider = offlinePackage.providers.find((item) => item.id === providerId);
  for (let position = 1; position <= jsaMaxParticipants; position += 1) {
    const staffId = read(`participantStaff${position}`);
    const employeeNumber = read(`participantEmployee${position}`);
    const member = staffId && provider ? provider.staff.find((item) => String(item.id) === staffId) : undefined;
    const employee = employeeNumber ? offlinePackage.tfsEmployees.find((item) => item.employeeNumber === employeeNumber) : undefined;
    const name = member?.name ?? employee?.name ?? read(`participant${position}Name`);
    if (!name) continue;
    fields[`participant${position}Name`] = name;
    fields[`participant${position}Job`] = employee?.job ?? read(`participant${position}Job`);
    fields[`participant${position}Company`] = member ? (provider?.name ?? "") : (employee?.department ?? read(`participant${position}Company`));
  }
  fields.participantCount = jsaMaxParticipants;
  fields.folio = capture.result?.folio ?? capture.provisionalFolio;
  fields.selfApprovalFise = true;

  const signatures: PermitSignature[] = capture.events.flatMap((event) =>
    event.type === "sign"
      ? [{ key: event.key, employeeNumber: capture.employeeNumber, signedAt: event.capturedAt, capturedAt: event.capturedAt, origin: "offline" as const, image: event.image }]
      : [],
  );
  const departmentId = Number(read("departmentId"));
  const subdepartmentId = Number(read("subdepartmentId"));
  const department = offlinePackage.areas.departments.find((item) => item.id === departmentId);
  const subdepartment = offlinePackage.areas.subdepartments.find((item) => item.id === subdepartmentId);
  const areaName = [department?.name, subdepartment?.name].filter(Boolean).join(" · ");

  const permit: WorkPermit = {
    id: capture.clientId,
    permitTypeSlug: capture.permitTypeSlug,
    status: "submitted",
    requestedByEmployeeNumber: capture.employeeNumber,
    providerId: provider ? String(provider.id) : null,
    signatures,
    fields,
    createdAt: capture.capturedAt,
    createdBy: capture.employeeNumber,
    updatedAt: capture.capturedAt,
    updatedBy: capture.employeeNumber,
  };
  return { permit, areaName };
}

/** Genera el PDF FO-0066 en el dispositivo y lo guarda (descarga). Devuelve false si falta la plantilla guardada. */
export async function download_offline_jsa_pdf(view: OfflineJsaView, offlinePackage: OfflinePackage): Promise<boolean> {
  const template = await load_jsa_template();
  if (!template) return false;
  const bytes = await build_jsa_pdf_with_template(template, view.permit, {
    resolve_signer_name: async (actorId) =>
      actorId === offlinePackage.actor.employeeNumber
        ? offlinePackage.actor.name
        : (offlinePackage.tfsEmployees.find((item) => item.employeeNumber === actorId)?.name ?? actorId),
  });
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `FO-0066_${String(view.permit.fields.folio)}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
