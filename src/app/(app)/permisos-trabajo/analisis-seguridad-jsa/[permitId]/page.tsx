import { DeletePermitButton } from "@/components/permisos/DeletePermitButton";
import { notFound } from "next/navigation";
import { tableClass, tdClass, thClass } from "@/components/administracion/estilos";
import { DetailCard } from "@/components/permisos/DetailCard";
import { FormAlert } from "@/components/permisos/FormAlert";
import { PermitDetailHeader } from "@/components/permisos/PermitDetailHeader";
import { SectionCard } from "@/components/permisos/SectionCard";
import { SignatureBox, format_date_time } from "@/components/permisos/SignatureBox";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { DisclosureCard } from "@/components/ui/DisclosureCard";
import {
  get_level_class,
  get_jsa_participants,
  get_jsa_selected_risk_ids,
  get_jsa_steps,
  get_participant_key,
  get_risk_level,
  is_jsa_self_approved,
  jsaApprovalSignatures,
  jsaChecklists,
  jsaEnvironmental,
  jsaHazards,
  jsaPermitQuestions,
  jsaSelfApprovalSkippedLabel,
  jsaSlug,
} from "@/config/jsa";
import { find_permit_type } from "@/config/tipos_permiso";
import { get_repositories } from "@/lib/data/proveedor_datos";
import { signErrorMessages } from "@/lib/permisos/mensajes_firma";
import { can_access_permit, can_edit_permit, require_permit_actor } from "@/lib/permisos/actor";
import { sign_jsa } from "@/lib/permisos/jsa_acciones";

interface JsaDetailPageProps {
  params: Promise<{ permitId: string }>;
  searchParams: Promise<{ error?: string }>;
}

/** Explicación que se muestra al intentar firmar una aprobación antes de que se cumplan las firmas previas. */
const blockedMessages: Record<string, string> = {
  operational_manager: "Es necesario que todos los participantes y el responsable de la tarea firmen antes.",
  hsea: "Es necesario que todos los participantes, el responsable de tarea y el responsable de área firmen antes.",
};

/** Mensajes de la firma del responsable del trabajo cuando el JSA lo autoriza Field Service. */
const selfApprovalPendingMessage = "Es necesario que todos los participantes firmen antes de autorizar el JSA.";
const selfApprovalOwnerMessage = "Este JSA lo autoriza Field Service: solo quien lo elaboró puede firmar como responsable del trabajo.";

const errorMessages: Record<string, string> = {
  ...signErrorMessages,
  participant_remove_role: "Solo el Supervisor HSEA y el Administrador HSEA pueden eliminar participantes.",
  participant_not_you:
    "Este participante está ligado a otra persona: solo ella (o un usuario de su proveedor, si es colaborador de un contratista) puede firmar por él.",
  signature: "La firma no es válida; dibújala de nuevo.",
  order: "Debes esperar a que firmen los participantes y el responsable anterior.",
  self_approval_owner: selfApprovalOwnerMessage,
};

export default async function JsaDetailPage({ params, searchParams }: JsaDetailPageProps) {
  const { permitId } = await params;
  const { error } = await searchParams;
  const repositories = get_repositories();
  const permit = await repositories.permits.get_by_id(permitId);
  const actor = await require_permit_actor();
  if (!permit || permit.fields.deletedAt || permit.permitTypeSlug !== jsaSlug || !can_access_permit(actor, permit)) notFound();
  const canEdit = await can_edit_permit(actor, permit);
  const departments = await repositories.organization.list_departments();
  const areaDepartment = departments.find((department) => department.id === permit.area?.departmentId);

  const events = await repositories.audit.list_events_by_entity("permisos_trabajo", permit.id);
  const steps = get_jsa_steps(permit);
  const participants = get_jsa_participants(permit);
  const removedParticipants = get_jsa_participants(permit, { includeRemoved: true }).filter((participant) => participant.removedAt);
  const selectedRisks = get_jsa_selected_risk_ids(permit);
  const selectedChecklists = String(permit.fields.checklists ?? "").split(",");
  const selectedEnvironmental = String(permit.fields.environmental ?? "").split(",");
  const maxRisk = Math.max(...steps.map((step) => step.risk));
  const maxLevel = get_risk_level(maxRisk);
  const requiresPermit = jsaPermitQuestions.some(
    (question) => permit.fields[question.field] === "yes",
  );
  const permitType = find_permit_type(jsaSlug);
  const jsaPath = `/permisos-trabajo/${jsaSlug}`;
  const isSelfApproved = is_jsa_self_approved(permit);
  const isAuthor = actor.actorType === "EMPLEADO" && actor.actorId === permit.requestedByEmployeeNumber;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Inicio", href: "/inicio" },
          { label: "Permisos de trabajo", href: "/permisos-trabajo" },
          { label: "Análisis de seguridad (JSA)", href: `/permisos-trabajo/${jsaSlug}` },
          { label: String(permit.fields.folio) },
        ]}
      />
      <PermitDetailHeader
        folio={String(permit.fields.folio)}
        typeName={permitType?.name ?? "Análisis de seguridad en el trabajo (JSA)"}
        formCode={permitType?.formCode}
        status={permit.status}
      >
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {canEdit && (
            <a href={`${jsaPath}/nuevo?editar=${permit.id}`} className="inline-flex min-h-11 items-center rounded-xl border border-brand-navy px-4 py-2 text-sm font-bold text-brand-navy hover:bg-neutral-light/40">
              Editar JSA
            </a>
          )}
          {actor.isAdmin === true && <DeletePermitButton permitId={permit.id} label="Eliminar AST" />}
        </div>
        <p className="mb-5">
          <span className={`inline-block rounded px-2.5 py-1 text-sm font-bold ${maxLevel.className}`}>
            Riesgo máximo {maxRisk} · {maxLevel.label}
          </span>
        </p>
        <p className="mb-5">
          <a
            href={`${jsaPath}/${permit.id}/pdf`}
            className="inline-flex min-h-11 items-center rounded-xl bg-brand-navy px-4 py-2 text-sm font-bold text-white hover:bg-brand-navy-alt focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-cyan"
          >
            Descargar PDF
          </a>
        </p>
        {error && errorMessages[error] && <FormAlert>{errorMessages[error]}</FormAlert>}
        {maxRisk > 12 && (
          <p role="alert" className="mb-5 rounded-xl border border-red-800 bg-red-600 px-4 py-3 text-sm font-bold text-white">
            {maxLevel.description}
          </p>
        )}
      </PermitDetailHeader>

      <DetailCard
        items={[
          { label: "Nombre del trabajo a ejecutar", value: String(permit.fields.jobName) },
          { label: "Ubicación del área de trabajo", value: String(permit.fields.location) },
          { label: "Departamento del área de trabajo", value: areaDepartment?.name ?? "No especificado" },
          { label: "Departamento / compañía del solicitante", value: String(permit.fields.company) },
          { label: "Fecha y hora", value: `${String(permit.fields.date)} · ${String(permit.fields.time)}` },
          { label: "Registrado por", value: permit.requestedByEmployeeNumber },
        ]}
      />

      <div className="mb-6">
        <SectionCard title="¿Requiere permiso de trabajo?">
          <p className="text-sm">
            {requiresPermit
              ? jsaPermitQuestions
                  .filter((question) => permit.fields[question.field] === "yes")
                  .map((question) => question.label)
                  .join(", ")
              : "No requiere permiso de trabajo."}
          </p>
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard title="Análisis del trabajo">
          <div className="overflow-x-auto rounded-xl border border-neutral-light">
            <table className={tableClass}>
              <caption className="sr-only">Análisis del trabajo</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>No</th>
                  <th scope="col" className={thClass}>Pasos del trabajo</th>
                  <th scope="col" className={thClass}>N° peligro</th>
                  <th scope="col" className={thClass}>Medidas de control</th>
                  <th scope="col" className={thClass}>Probabilidad</th>
                  <th scope="col" className={thClass}>Severidad</th>
                  <th scope="col" className={thClass}>R</th>
                </tr>
              </thead>
              <tbody>
                {steps.map((step) => {
                  const level = get_risk_level(step.risk);
                  return (
                    <tr key={step.number}>
                      <td className={`${tdClass} font-bold`}>{step.number}</td>
                      <td className={tdClass}>{step.description}</td>
                      <td className={tdClass}>{step.hazards}</td>
                      <td className={tdClass}>{step.controls}</td>
                      <td className={tdClass}>
                        <span className={`inline-block rounded px-2 py-0.5 font-bold ${get_level_class(step.probability)}`}>
                          {step.probability}
                        </span>
                      </td>
                      <td className={tdClass}>
                        <span className={`inline-block rounded px-2 py-0.5 font-bold ${get_level_class(step.severity)}`}>
                          {step.severity}
                        </span>
                      </td>
                      <td className={tdClass}>
                        <span
                          title={level.label}
                          className={`inline-block whitespace-nowrap rounded px-2 py-0.5 font-bold ${level.className}`}
                        >
                          {step.risk} · {level.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>

      {selectedRisks.length > 0 && (
        <DisclosureCard title="Peligros y riesgos seleccionados">
          <ul className="space-y-1 text-sm">
            {jsaHazards.flatMap((hazard) =>
              hazard.risks
                .filter((risk) => selectedRisks.includes(risk.id))
                .map((risk) => (
                  <li key={risk.id}>
                    <strong>{risk.id}</strong> {hazard.name}: {risk.text}
                  </li>
                )),
            )}
          </ul>
        </DisclosureCard>
      )}

      <DetailCard
        items={[
          {
            label: "Check list aplicables",
            value:
              jsaChecklists
                .filter((item) => selectedChecklists.includes(item.slug))
                .map((item) => item.label)
                .join(", ") || "Ninguno",
          },
          {
            label: "Aspectos ambientales",
            value:
              [
                ...jsaEnvironmental
                  .filter((item) => selectedEnvironmental.includes(item.slug))
                  .map((item) => item.label),
                ...(permit.fields.environmentalOther ? [`Otro: ${String(permit.fields.environmentalOther)}`] : []),
              ].join(", ") || "Ninguno",
          },
        ]}
      />

      <div className="mb-6">
        <SectionCard
          title="Personal que participa en el análisis"
          description="Cada participante debe contar con su firma en el análisis de seguridad."
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((participant) => (
              <SignatureBox
                key={participant.position}
                action={sign_jsa}
                permit={permit}
                signatureKey={get_participant_key(participant.position)}
                label={`${participant.name} · ${participant.job} · ${participant.company}`}
                canSign
              />
            ))}
          </div>
          {removedParticipants.length > 0 && (
            <div className="mt-4 text-xs text-neutral-dark">
              <p className="font-bold">Participantes eliminados (se conservan como evidencia)</p>
              <ul className="mt-1 space-y-1">
                {removedParticipants.map((participant) => {
                  const signed = permit.signatures.some((signature) => signature.key === get_participant_key(participant.position));
                  return (
                    <li key={participant.position}>
                      #{participant.position} · {participant.name} · {participant.company} · eliminado el {format_date_time(participant.removedAt ?? "")}{signed ? " · había firmado" : ""}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="mb-6">
        <SectionCard title="Aprobaciones">
          {isSelfApproved && (
            <p className="mb-3 rounded-lg border border-brand-cyan bg-cyan-50/50 px-3 py-2 text-sm text-brand-navy">
              <strong>Autorización Field Service.</strong> Este JSA lo elaboró personal de Field Service: queda autorizado
              con la firma de quien lo elaboró como responsable del trabajo, una vez que firmen todos los participantes.
              No requiere las firmas del responsable del área ni de HSE.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            {jsaApprovalSignatures.map((item) => {
              const isSkipped = isSelfApproved && item.key !== "executor";
              const isSelfApproval = isSelfApproved && item.key === "executor";
              return (
                <SignatureBox
                  key={item.key}
                  action={sign_jsa}
                  permit={permit}
                  signatureKey={item.key}
                  label={item.label}
                  description={isSkipped ? jsaSelfApprovalSkippedLabel : item.help}
                  canSign={permit.status === "submitted" && (!isSelfApproval || isAuthor)}
                  disabled={isSkipped}
                  blockedMessage={
                    isSelfApproval ? (isAuthor ? selfApprovalPendingMessage : selfApprovalOwnerMessage) : blockedMessages[item.key]
                  }
                />
              );
            })}
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Historial">
        <ol className="space-y-2 border-l-2 border-neutral-light pl-4 text-sm">
          {events.map((event) => (
            <li key={event.id}>
              <span className="font-bold">{String(event.details.event ?? event.action)}</span>
              {event.details.key ? ` (${String(event.details.key)})` : ""}
              <span className="block text-xs text-neutral-dark">
                {format_date_time(event.occurredAt)} · {event.actorId}
              </span>
            </li>
          ))}
        </ol>
      </SectionCard>
    </>
  );
}
