"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  find_document_type,
  is_work_type_code,
  type DocumentTypeCode,
  type WorkTypeCode,
} from "@/config/documentos_contratista";
import { contractorTypes, type ContractorTypeCode } from "@/config/tipos_contratista";
import type { ActorIdentity } from "@/domain/acceso";
import type { DocumentSubject, ProviderEmployee, ReviewResult } from "@/domain/contratistas";
import type { ActionState } from "@/lib/administracion/estado";
import { can_manage_provider, can_register_employees } from "@/lib/auth/guardas";
import { get_session, type Session } from "@/lib/auth/sesion";
import { AccessDeniedError, is_expected_error, ValidationError } from "@/lib/data/errores";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { verify_access_token } from "@/lib/acceso/token_acceso";
import { delete_employee_photo, upload_employee_photo } from "@/lib/colaboradores/foto";
import { format_duration, get_worked_ms } from "./horas";
import { delete_document_file, upload_document } from "@/lib/documentos/servicio";
import { get_translator } from "@/lib/idioma/idioma";
import { maxImportRows, parse_employees_csv } from "./csv";

function read_text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function read_optional(formData: FormData, name: string): string | null {
  return read_text(formData, name) || null;
}

function read_id(formData: FormData, name: string): number {
  const id = Number(read_text(formData, name));
  if (!Number.isSafeInteger(id) || id <= 0) throw new ValidationError("Solicitud inválida");
  return id;
}

function to_actor(session: Session): ActorIdentity {
  return session.kind === "EMPLEADO"
    ? { kind: "EMPLEADO", employeeNumber: session.employeeNumber }
    : { kind: "USUARIO_PROVEEDOR", providerUserId: session.providerUserId };
}

/** Resultado de una acción: solo el mensaje, o el mensaje con datos de un solo uso (credenciales). */
type ActionOutcome = string | { message: string; secret?: string; credentials?: ActionState["credentials"] };

async function run_action(
  paths: string[],
  work: (session: Session, actor: ActorIdentity) => Promise<ActionOutcome>,
  options?: { allowProviderMember?: boolean },
): Promise<ActionState> {
  const session = await get_session();
  if (!session) redirect("/login");
  // El control de contratistas es del administrador del proveedor; un colaborador solo usa permisos de trabajo
  // (y las acciones que, como subir su propia foto, lo permiten expresamente).
  if (session.kind === "USUARIO_PROVEEDOR" && !session.isAdministrator && !options?.allowProviderMember) {
    const t = await get_translator();
    return { ok: false, message: t("contractors.actions.onlyProviderAdmin") };
  }
  try {
    const outcome = await work(session, to_actor(session));
    for (const path of paths) revalidatePath(path);
    return typeof outcome === "string" ? { ok: true, message: outcome } : { ok: true, ...outcome };
  } catch (error) {
    if (is_expected_error(error)) return { ok: false, message: error.message };
    throw error;
  }
}

/** Solo empleados TFS (revisión médica/HSEA, bitácora de ingresos): los proveedores no. */
async function run_employee_action(
  paths: string[],
  work: (employeeNumber: string) => Promise<string>,
): Promise<ActionState> {
  return run_action(paths, async (session) => {
    if (session.kind !== "EMPLEADO") throw new AccessDeniedError("ser empleado TFS");
    return work(session.employeeNumber);
  });
}

/* ---- Personal ---- */

type AccountCredentials = NonNullable<ActionState["credentials"]>[number];

/**
 * Crea la cuenta de acceso (usuario y contraseña temporal) de un colaborador recién dado de alta, vinculada a él
 * y sin ser administradora. Si falla devuelve el motivo: el colaborador ya existe y se le puede crear la cuenta a mano.
 */
async function create_employee_account(
  providerId: number,
  employee: ProviderEmployee,
  actor: ActorIdentity,
): Promise<AccountCredentials | { error: string }> {
  try {
    const created = await get_repositories().providerUsers.create_user(
      {
        providerId,
        firstName: employee.firstName,
        paternalSurname: employee.paternalSurname,
        maternalSurname: employee.maternalSurname,
        providerEmployeeId: employee.id,
        email: null,
        isAdministrator: false,
      },
      actor,
    );
    const name = [employee.firstName, employee.middleName, employee.paternalSurname, employee.maternalSurname]
      .filter(Boolean)
      .join(" ");
    return { name, username: created.user.username, password: created.temporaryPassword };
  } catch (error) {
    if (is_expected_error(error)) return { error: error.message };
    throw error;
  }
}

function assert_can_register_employees(session: Session, providerId: number): void {
  if (!can_register_employees(session, providerId)) {
    throw new AccessDeniedError("ser Administrador HSEA o administrador del proveedor");
  }
}

export async function add_provider_employee_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const providerId = read_id(formData, "providerId");
  return run_action([`/contratistas/${providerId}/personal`], async (session, actor) => {
    assert_can_register_employees(session, providerId);
    const employee = await get_repositories().providerEmployees.add_employee(
      providerId,
      {
        firstName: read_text(formData, "firstName"),
        middleName: read_optional(formData, "middleName"),
        paternalSurname: read_text(formData, "paternalSurname"),
        maternalSurname: read_optional(formData, "maternalSurname"),
        curp: read_optional(formData, "curp"),
        nss: read_optional(formData, "nss"),
        passport: read_optional(formData, "passport"),
        jobTitle: read_text(formData, "jobTitle"),
        workTypes: formData.getAll("workTypes").filter((v): v is string => typeof v === "string").filter(is_work_type_code),
      },
      actor,
    );
    const account = await create_employee_account(providerId, employee, actor);
    const t = await get_translator();
    return "error" in account
      ? t("contractors.actions.employeeAddedNoAccount", { error: account.error })
      : { message: t("contractors.actions.employeeAddedWithAccount"), credentials: [account] };
  });
}

export async function import_provider_employees_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const providerId = read_id(formData, "providerId");
  return run_action([`/contratistas/${providerId}/personal`], async (session, actor) => {
    assert_can_register_employees(session, providerId);
    const t = await get_translator();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new ValidationError(t("contractors.actions.selectCsv"));
    if (file.size > 1024 * 1024) throw new ValidationError(t("contractors.actions.csvTooLarge"));

    const parsed = parse_employees_csv(await file.text());
    if (parsed.errorCode) throw new ValidationError(t(`contractors.actions.csv.${parsed.errorCode}`, { max: maxImportRows }));
    if (parsed.error) throw new ValidationError(parsed.error);
    if (parsed.rows.length === 0) throw new ValidationError(t("contractors.actions.csvNoRows"));

    const result = await get_repositories().providerEmployees.import_employees(providerId, parsed.rows, actor);
    // El motivo de cada renglón rechazado viene del repositorio (se muestra tal cual).
    const rejected = result.rejected
      .slice(0, 10)
      .map((item) => t("contractors.actions.rejectedRow", { row: item.row + 1, reason: item.reason }));
    const more =
      result.rejected.length > rejected.length
        ? t("contractors.actions.andMore", { count: result.rejected.length - rejected.length })
        : "";

    const credentials: AccountCredentials[] = [];
    const accountErrors: string[] = [];
    for (const employee of result.created) {
      const account = await create_employee_account(providerId, employee, actor);
      if ("error" in account) accountErrors.push(account.error);
      else credentials.push(account);
    }
    const accountNote =
      accountErrors.length > 0
        ? t("contractors.actions.accountNote", { count: accountErrors.length, error: accountErrors[0] ?? "" })
        : "";
    const message =
      result.rejected.length === 0
        ? t("contractors.actions.importedAll", { count: result.created.length, note: accountNote })
        : t("contractors.actions.importedPartial", {
            created: result.created.length,
            rejected: result.rejected.length,
            details: rejected.join("; "),
            more,
            note: accountNote,
          });
    return { message, credentials };
  });
}

export async function deactivate_provider_employee_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const providerId = read_id(formData, "providerId");
  return run_action([`/contratistas/${providerId}/personal`], async (_session, actor) => {
    await get_repositories().providerEmployees.deactivate_employee(read_id(formData, "employeeId"), read_text(formData, "reason"), actor);
    return (await get_translator())("contractors.actions.employeeDeactivated");
  });
}

/**
 * Revierte la baja de un colaborador: el administrador de su proveedor o empleados TFS con `contratistas:gestionar`
 * (el repositorio lo valida de nuevo).
 */
export async function reactivate_provider_employee_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const providerId = read_id(formData, "providerId");
  const employeeId = read_id(formData, "employeeId");
  return run_action(
    [`/contratistas/${providerId}/personal`, `/contratistas/${providerId}/personal/${employeeId}/documentos`],
    async (session, actor) => {
      if (!can_manage_provider(session, providerId)) {
        throw new AccessDeniedError("ser administrador del proveedor o empleado TFS con permiso para gestionar contratistas");
      }
      const employee = await get_repositories().providerEmployees.get_employee(employeeId);
      // El colaborador debe pertenecer al proveedor de la ficha (las rutas a revalidar salen de él).
      const t = await get_translator();
      if (!employee || employee.providerId !== providerId) throw new ValidationError(t("contractors.actions.invalidRequest"));
      if (session.kind === "USUARIO_PROVEEDOR") {
        // Con la cuenta eliminada seguiría oculto en el listado aunque se reactive; la cuenta solo la recupera HSEA.
        const hiddenIds = await get_repositories().providerUsers.list_employee_ids_with_inactive_account(providerId);
        if (hiddenIds.includes(employeeId)) throw new ValidationError(t("contractors.staff.inactiveAccountRemoved"));
      }
      await get_repositories().providerEmployees.reactivate_employee(employeeId, read_text(formData, "reason"), actor);
      return t("contractors.actions.employeeReactivated");
    },
  );
}

/**
 * Sube la fotografía del colaborador (pantalla de acceso a planta); la anterior se conserva en el historial.
 * Además del administrador del proveedor y del personal TFS, el propio colaborador puede subir la suya.
 */
export async function upload_employee_photo_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const returnPath = read_text(formData, "returnPath");
  return run_action(
    returnPath ? [returnPath] : [],
    async (session, actor) => {
      const employeeId = read_id(formData, "employeeId");
      if (session.kind === "USUARIO_PROVEEDOR" && !session.isAdministrator && session.providerEmployeeId !== employeeId) {
        throw new AccessDeniedError("ser el propio colaborador o el administrador del proveedor");
      }
      const t = await get_translator();
      const file = formData.get("file");
      if (!(file instanceof File)) throw new ValidationError(t("contractors.actions.selectPhoto"));
      await upload_employee_photo(employeeId, file, actor);
      return t("contractors.actions.photoSaved");
    },
    { allowProviderMember: true },
  );
}

export async function delete_employee_photo_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const returnPath = read_text(formData, "returnPath");
  return run_action(returnPath ? [returnPath] : [], async (_session, actor) => {
    await delete_employee_photo(read_id(formData, "employeeId"), read_text(formData, "reason"), actor);
    return (await get_translator())("contractors.actions.photoDeleted");
  });
}

export async function set_work_types_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const providerId = read_id(formData, "providerId");
  const employeeId = read_id(formData, "employeeId");
  return run_action([`/contratistas/${providerId}/personal/${employeeId}/documentos`], async (_session, actor) => {
    const workTypes: WorkTypeCode[] = formData
      .getAll("workTypes")
      .filter((value): value is string => typeof value === "string")
      .filter(is_work_type_code);
    await get_repositories().providerEmployees.set_work_types(employeeId, workTypes, actor);
    return (await get_translator())("contractors.actions.workTypesUpdated");
  });
}

/* ---- Equipos ---- */

export async function add_equipment_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const providerId = read_id(formData, "providerId");
  return run_action([`/contratistas/${providerId}/equipos`], async (_session, actor) => {
    await get_repositories().equipment.add_equipment(
      providerId,
      {
        equipmentType: read_text(formData, "equipmentType"),
        description: read_optional(formData, "description"),
        brand: read_optional(formData, "brand"),
        model: read_optional(formData, "model"),
        serialNumber: read_optional(formData, "serialNumber"),
        plates: read_optional(formData, "plates"),
      },
      actor,
    );
    return (await get_translator())("contractors.actions.equipmentAdded");
  });
}

export async function deactivate_equipment_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const providerId = read_id(formData, "providerId");
  return run_action([`/contratistas/${providerId}/equipos`], async (_session, actor) => {
    await get_repositories().equipment.deactivate_equipment(read_id(formData, "equipmentId"), read_text(formData, "reason"), actor);
    return (await get_translator())("contractors.actions.equipmentDeactivated");
  });
}

/* ---- Documentos ---- */

function read_subject(formData: FormData): DocumentSubject {
  const id = read_id(formData, "subjectId");
  const kind = read_text(formData, "subjectKind");
  if (kind === "EQUIPO") return { kind: "EQUIPO", equipmentId: id };
  if (kind === "PROVEEDOR") return { kind: "PROVEEDOR", providerId: id };
  return { kind: "EMPLEADO_PROVEEDOR", providerEmployeeId: id };
}

export async function upload_document_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const returnPath = read_text(formData, "returnPath");
  return run_action(returnPath ? [returnPath] : [], async (_session, actor) => {
    const t = await get_translator();
    const file = formData.get("file");
    if (!(file instanceof File)) throw new ValidationError(t("contractors.actions.selectFile"));
    const documentTypeCode = read_text(formData, "documentTypeCode");
    const type = find_document_type(documentTypeCode);
    if (!type) throw new ValidationError(t("contractors.actions.unknownDocumentType"));

    const { version } = await upload_document(
      {
        subject: read_subject(formData),
        documentTypeCode: type.code as DocumentTypeCode,
        file,
        issueDate: read_optional(formData, "issueDate"),
        expiryDate: read_optional(formData, "expiryDate"),
      },
      actor,
    );
    return t("contractors.actions.documentUploaded", { version: version.versionNumber });
  });
}

export async function review_document_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  // Se puede revisar desde la bandeja o desde la documentación de cada colaborador o equipo.
  const returnPath = read_text(formData, "returnPath");
  return run_employee_action(returnPath ? ["/contratistas/revision", returnPath] : ["/contratistas/revision"], async (employeeNumber) => {
    const t = await get_translator();
    const result = read_text(formData, "result");
    if (result !== "APROBADO" && result !== "RECHAZADO") throw new ValidationError(t("contractors.actions.invalidResult"));
    await get_repositories().documents.review_version(
      { versionId: read_text(formData, "versionId"), result: result as ReviewResult, reason: read_optional(formData, "reason") },
      employeeNumber,
    );
    return result === "APROBADO" ? t("contractors.actions.documentApproved") : t("contractors.actions.documentRejected");
  });
}

/** Elimina a mano el archivo de una versión (administrador del proveedor o `contratistas:gestionar`); el registro se conserva. */
export async function delete_document_file_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const returnPath = read_text(formData, "returnPath");
  return run_action(returnPath ? [returnPath] : [], async (_session, actor) => {
    await delete_document_file(read_text(formData, "versionId"), read_text(formData, "reason"), actor);
    return (await get_translator())("contractors.actions.fileDeleted");
  });
}

/** Revoca una aprobación por error humano (solo administración); el semáforo del colaborador pasa a ROJO. */
export async function revoke_review_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const returnPath = read_text(formData, "returnPath");
  return run_employee_action(returnPath ? [returnPath, "/contratistas/revision"] : ["/contratistas/revision"], async (employeeNumber) => {
    await get_repositories().documents.revoke_review(read_text(formData, "versionId"), read_text(formData, "reason"), employeeNumber);
    return (await get_translator())("contractors.actions.approvalRevoked");
  });
}

/* ---- Bitácora de ingresos ---- */

export async function register_entry_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return run_employee_action(["/contratistas/ingresos", "/contratistas/ingresos/historial"], async (employeeNumber) => {
    const entry = await get_repositories().entries.register_entry(
      {
        providerEmployeeId: read_id(formData, "providerEmployeeId"),
        eppComplete: formData.get("eppComplete") === "on",
        notes: read_optional(formData, "notes"),
      },
      employeeNumber,
    );
    const t = await get_translator();
    // El motivo de la denegación se guarda en la bitácora y se muestra tal cual.
    return entry.result === "PERMITIDO"
      ? t("contractors.actions.entryAllowed")
      : t("contractors.actions.entryDenied", { reason: entry.denialReason ?? "" });
  });
}

/**
 * Registra la salida. Exige el texto del QR del propio colaborador (escaneado en caseta): debe ser válido y pertenecer
 * al ingreso que se cierra, así nadie sale en nombre de otro.
 */
export async function register_exit_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return run_employee_action(["/contratistas/ingresos", "/contratistas/ingresos/historial"], async (employeeNumber) => {
    const t = await get_translator();
    const entryId = read_text(formData, "entryId");
    const scannedEmployeeId = verify_access_token(read_text(formData, "token"));
    if (scannedEmployeeId === null) throw new ValidationError(t("contractors.actions.scanQrForExit"));

    const { entries } = get_repositories();
    const open = (await entries.list_open_entries()).find((entry) => entry.id === entryId);
    if (!open) throw new ValidationError(t("contractors.actions.entryNotOpen"));
    if (open.providerEmployeeId !== scannedEmployeeId) throw new ValidationError(t("contractors.actions.qrMismatch"));

    const closed = await entries.register_exit(entryId, employeeNumber);
    const worked = get_worked_ms(closed);
    return worked === null
      ? t("contractors.actions.exitRecorded")
      : t("contractors.actions.exitRecordedTime", { duration: format_duration(worked) });
  });
}

/**
 * Salida manual (respaldo, sin QR): igual que el ingreso manual, pero con motivo obligatorio. La bitácora solo admite
 * completar la salida, así que el motivo y el método quedan en el evento de auditoría.
 */
export async function register_manual_exit_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  return run_employee_action(["/contratistas/ingresos", "/contratistas/ingresos/historial"], async (employeeNumber) => {
    const t = await get_translator();
    const entryId = read_text(formData, "entryId");
    const reason = read_text(formData, "reason");
    if (!reason) throw new ValidationError(t("contractors.actions.manualReasonRequired"));
    const closed = await get_repositories().entries.register_exit(entryId, employeeNumber, { manualReason: reason });
    const worked = get_worked_ms(closed);
    return worked === null
      ? t("contractors.actions.manualExitRecorded")
      : t("contractors.actions.manualExitRecordedTime", { duration: format_duration(worked) });
  });
}

/* ---- Registro público de proveedores ---- */

/**
 * Autorregistro de una empresa (sin sesión): queda pendiente hasta que HSEA la apruebe y le cree su
 * cuenta. Un campo oculto "website" atrapa a los robots simples (los humanos no lo ven ni lo llenan).
 */
export async function register_provider_action(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const t = await get_translator();
  if (read_text(formData, "website")) return { ok: true, message: t("contractors.actions.registrationReceived") };
  const types = formData
    .getAll("contractorTypes")
    .filter((value): value is ContractorTypeCode => contractorTypes.some((type) => type.code === value));
  try {
    await get_repositories().providers.register_provider({
      name: read_text(formData, "name"),
      taxId: read_text(formData, "taxId"),
      imssEmployerRegistration: read_optional(formData, "imssEmployerRegistration"),
      contactEmail: read_text(formData, "contactEmail"),
      phone: read_optional(formData, "phone"),
      contractorTypes: types,
      // El repositorio lo limpia (espacios) y pone la primera letra en mayúscula; es obligatorio con "Otro".
      otherContractorType: read_optional(formData, "otherContractorType"),
      contactFirstName: read_text(formData, "contactFirstName"),
      contactPaternalSurname: read_text(formData, "contactPaternalSurname"),
      contactMaternalSurname: read_optional(formData, "contactMaternalSurname"),
    });
    return {
      ok: true,
      message: t("contractors.actions.registrationReceivedFull"),
    };
  } catch (error) {
    if (is_expected_error(error)) return { ok: false, message: error.message };
    throw error;
  }
}
