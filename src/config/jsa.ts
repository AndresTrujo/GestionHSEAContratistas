import type { WorkTypeCode } from "@/config/documentos_contratista";
import type { WorkPermit } from "@/domain/permisos";

/** Estructura del formato FO-0066 (Análisis de seguridad en el trabajo, JSA). */
export const jsaSlug = "analisis-seguridad-jsa";
/** Pasos que trae el formato impreso; al llenarlos todos se pueden agregar más hasta `jsaMaxSteps`. */
export const jsaInitialSteps = 12;
export const jsaMaxSteps = 30;
export const jsaMaxParticipants = 6;

/** ¿Requiere permiso de trabajo? Si todas son NO, "no requiere permiso de trabajo". */
export const jsaPermitQuestions = [
  { field: "permitHeights", label: "Trabajos en altura" },
  { field: "permitConfined", label: "Trabajos en espacios confinados" },
  { field: "permitHot", label: "Trabajos en caliente" },
  { field: "permitHazardous", label: "Trabajos peligrosos (eléctrico, excavaciones y maniobras)" },
] as const;

/**
 * Trabajo específico (con DC-3) que exige cada respuesta SÍ; los contratistas que participen deben tener esa
 * certificación aprobada. "Trabajos peligrosos" no tiene un DC-3 propio en el catálogo.
 */
export const jsaPermitWorkTypes: Partial<Record<(typeof jsaPermitQuestions)[number]["field"], WorkTypeCode>> = {
  permitHeights: "ALTURAS",
  permitConfined: "CONFINADOS",
  permitHot: "CALIENTES",
};

export const jsaScale = [1, 2, 3, 4] as const;

/** Colores de los niveles 1 a 4 de probabilidad y severidad (verde, amarillo, naranja, rojo). */
export function get_level_class(value: number): string {
  if (value <= 1) return "bg-lime-400 text-brand-navy";
  if (value === 2) return "bg-yellow-300 text-brand-navy";
  if (value === 3) return "bg-orange-400 text-brand-navy";
  return "bg-red-600 text-white";
}

export const jsaProbabilityLevels = [
  { value: 1, label: "Control aceptable", description: "El peligro es controlado mediante controles de ingeniería." },
  { value: 2, label: "Control considerable", description: "El peligro es controlado mediante controles de ingeniería/humano-dependientes que impiden la interacción con el personal." },
  { value: 3, label: "Control mejorable", description: "El peligro es controlado mediante controles administrativos que instruyen al personal la forma segura." },
  { value: 4, label: "Control deficiente", description: "El peligro es controlado únicamente con el uso e implementación del EPP." },
] as const;

export const jsaSeverityLevels = [
  { value: 1, label: "Ligeramente dañino", description: "Lesiones que solo requieren atención de primeros auxilios." },
  { value: 2, label: "Dañino", description: "Lesiones que requieren tratamiento médico." },
  { value: 3, label: "Altamente dañino", description: "Lesiones que generan actividades reducidas o restringidas o una incapacidad." },
  { value: 4, label: "Extremadamente dañino", description: "Lesiones que generan incapacidad permanente total o parcial." },
] as const;

/** Nivel de riesgo; `key` identifica el nivel para traducir su nombre y descripción (`jsa.riskLevels`). */
export type RiskLevelKey = "acceptable" | "notable" | "important" | "unacceptable";

export function get_risk_level(risk: number): {
  key: RiskLevelKey;
  label: string;
  description: string;
  className: string;
} {
  if (risk <= 4) {
    return {
      key: "acceptable",
      label: "Riesgo aceptable",
      description: "El trabajador puede continuar sus actividades.",
      className: "bg-lime-400 text-brand-navy",
    };
  }
  if (risk <= 8) {
    return {
      key: "notable",
      label: "Riesgo notable",
      description: "Se pueden implementar mejoras en los controles.",
      className: "bg-yellow-300 text-brand-navy",
    };
  }
  if (risk <= 12) {
    return {
      key: "important",
      label: "Riesgo importante",
      description: "El trabajador puede continuar sus actividades; se deben implementar mejoras en los controles.",
      className: "bg-orange-400 text-brand-navy",
    };
  }
  return {
    key: "unacceptable",
    label: "Riesgo inaceptable",
    description:
      "El trabajador no puede continuar sus actividades; se debe implementar un control inmediato y/o temporal y programar un control definitivo de prevención.",
    className: "bg-red-600 text-white",
  };
}

/**
 * Un paso con R ≥ este umbral no deja crear el JSA hasta mitigarlo: se eligen contramedidas y se recalcula P × S como
 * riesgo residual, que debe quedar por debajo del umbral. El riesgo inicial del paso se conserva como evidencia.
 */
export const jsaUnacceptableRiskThreshold = 12;

export function requires_residual_risk(risk: number): boolean {
  return risk >= jsaUnacceptableRiskThreshold;
}

/**
 * Contramedidas sugeridas para mitigar un riesgo inaceptable (controles administrativos-manual limitativos). Se guardan
 * por id; el texto en español es el del PDF y la pantalla lo traduce por id (`jsa.residual.countermeasures`).
 */
export const jsaRiskCountermeasures = [
  { id: "specificPpe", label: "Uso de EPP específico para la actividad (ERA, arnés, otros)" },
  { id: "mechanicalLifting", label: "Buscar un medio mecánico para izaje" },
  { id: "replaceTool", label: "Sustituir la herramienta o equipo para la tarea" },
  { id: "workRhythm", label: "Establecer ritmo de trabajo (ej. 30-15, 45-15, 50-10 minutos de trabajo-descanso)" },
  { id: "extraPerson", label: "Solicitar apoyo de otra persona" },
] as const;
export type JsaCountermeasureId = (typeof jsaRiskCountermeasures)[number]["id"];
export const jsaRiskCountermeasureIds: string[] = jsaRiskCountermeasures.map((item) => item.id);

export function is_jsa_countermeasure_id(value: string): value is JsaCountermeasureId {
  return jsaRiskCountermeasureIds.includes(value);
}

/** Catálogo de peligros y riesgos (reverso del formato); los ids son "peligro.riesgo". */
const hazardDefinitions: [string, string[]][] = [
  ["Condiciones de clima extremo", ["Exposición a temperaturas extremas"]],
  ["Diseño de estación de trabajo", ["Acceso deficiente o espacio inadecuado"]],
  ["Eléctrico", [
    "Contacto con electricidad directa o indirecta. Puede ser corriente alterna o directa.",
    "Quemaduras en piel por electricidad",
    "Sobrecarga a equipos o maquinaria de corriente eléctrica",
    "Generación de arco eléctrico",
  ]],
  ["Empujar y tirar", [
    "Perder el equilibrio al empujar o tirar una carga",
    "Empujar o tirar de un objeto (tolvas, carros de herramientas, etc.)",
  ]],
  ["Espacios confinados", [
    "Falta de oxígeno en espacio confinado.",
    "Inhalación de alguna sustancia tóxica en el espacio confinado.",
    "Incendios generados por las sustancias inflamables del espacio confinado.",
  ]],
  ["Estrés por calor", [
    "Insolación por estar expuesto al sol por varias horas.",
    "Agotamiento, mareos, desmayo por actividades físicas agotadoras en un ambiente caluroso, pueden ser internas o externas",
  ]],
  ["Explosión", [
    "Fugas de oxígeno, hidrógeno, CO o gases pueden conducir a una explosión.",
    "Combustible almacenado en tanques que al contacto con cualquier chispa genera explosión.",
  ]],
  ["Falla estructural", ["Caída de estructuras y/o equipos por mala instalación o por falta de mantenimiento"]],
  ["Fuego", [
    "Incendio en maquinaria, instalaciones y/o equipos.",
    "Quemaduras en personal por contacto con fuego.",
  ]],
  ["Grúas puente y otras tipologías de grúas", [
    "Caída de carga de una grúa (problemas de magnetización, rotura de la eslinga, o algún otro de sus componentes).",
    "Caída de componentes de una grúa.",
  ]],
  ["Iluminación inadecuada", [
    "Tropiezos, caídas, por falta de iluminación en el área de trabajo.",
    "Problemas oculares por forzar vista debido a iluminación inadecuada",
  ]],
  ["La manipulación de cargas bajas a alta frecuencia", [
    "Dolor y fatiga por manejo de cargas bajas a alta frecuencia (trabajo repetitivo).",
  ]],
  ["Láser", ["Cortes por láser", "Quemaduras en piel."]],
  ["Levantamiento y transporte", [
    "Lesiones al levantar o transportar cargas manualmente.",
    "Machucones y/o atrapamientos al levantar o trasladar objetos sin asistencia mecánica",
  ]],
  ["Maquinaria en movimiento", [
    "Atrapado por algún elemento rotativo o de desplazamiento de una maquinaria o equipo.",
  ]],
  ["Material en movimiento descontrolado (caída, rodamiento, proyectado)", [
    "Caída y/o rodamiento de piezas u objetos de maquinaria, equipos y/o equipos automotores en movimiento.",
  ]],
  ["Metal caliente", ["Quemaduras causadas por equipos y objetos calientes en contacto con la piel"]],
  ["Objetos peligrosos que pudieran generar lesión con partes filosas", [
    "Cortes con rebabas de tuberías, sierras de corte, herramientas, etc",
  ]],
  ["Objetos que caen", ["Herramienta y objetos que pudiera caer de un andamio, escaleras o alguna estructura"]],
  ["Peligros vecinales", [
    "Afectaciones por rutas de despegue/aterrizaje de aviones, centrales nucleares, almacenes de gas, industria química, ferrocarriles, barcos para el transporte de tubería, etc",
  ]],
  ["Proyección de elementos/materiales", [
    "Proyección de piezas debido a la rotura de un disco de pulidora.",
    "Proyección de rebabas u otros materiales",
  ]],
  ["Radiación ionizante", [
    "Estar expuesto a fuentes radiactivas cuando el obturador esté abierto o cuando esté fuera de su blindaje.",
  ]],
  ["Radiación no ionizante y radiación electromagnética", [
    "Radiaciones ultravioletas; equipos de soldadura, lámparas solares",
    "Radiación infrarroja; hornos de arco eléctrico, material candente, lámparas de infrarrojos.",
  ]],
  ["Resbalones, tropezones y caídas", [
    "Tropezar y/o golpearse con objetos sueltos en oficinas, pisos, escaleras, plataformas, etc",
    "Deslizamiento en superficies grasientas, mojadas, sucias, o agujeros.",
    "Golpearse con partes sobresalientes u objetos mal apilados/colocados.",
  ]],
  ["Ruido", ["Exposición a sonidos mayor a 85 decibeles con un tiempo de exposición mayor a 8 horas"]],
  ["Tareas y herramientas manuales", [
    "Machucones con herramientas manuales durante una actividad.",
    "Golpes o cortes ocasionados por la propia herramienta manual, eléctrica o neumática durante la actividad.",
  ]],
  ["Trabajos en alturas", [
    "Caídas de una plataforma, andamios, escaleras, techos y/o caer en una cavidad subterránea (mayor a 1.8 m).",
  ]],
  ["Trabajar solo", [
    "El trabajador puede estar expuesto a una situación de emergencia donde no puede ser auxiliado o supervisado",
  ]],
  ["Vehículos en planta (automóviles, camiones, remolques, otros vehículos)", [
    "Choques entre vehículos",
    "Atropellamiento a personal",
    "Volcadura de vehículos.",
  ]],
  ["Vehículos fuera de planta (automóviles, camiones, remolques, otros vehículos)", [
    "Colisión de vehículos fuera de las instalaciones",
    "Ser atropellado fuera de planta en el trayecto al trabajo",
  ]],
  ["Vibración cuerpo entero", [
    "Exposición a vibraciones fuera del rango permitido al operar grúas y equipos pesados (montacargas, retroexcavadoras).",
  ]],
  ["Vibración mano brazo", [
    "Exposición a vibraciones fuera de rango permitido al usar herramientas de potencias vibratorias (esmerilado, taladrado y martillos neumáticos, etc.).",
  ]],
  ["Video, monitor y pantalla", ["Brillo excesivo en monitores y/o pantallas que cause problemas oculares"]],
  ["Exposición a microorganismos", ["Picaduras de insectos y arácnidos (escorpiones, arañas, abejas, etc.)"]],
  ["Inhalación, ingestión, absorción de sustancias químicas", [
    "Inhalación de sustancias peligrosas tales como polvos, humos, nieblas, vapores o gases existan o estén produciéndose en el lugar de trabajo.",
  ]],
  ["Agentes psicosociales", [
    "Ataques verbales, palabras altisonantes, humillaciones, extorsión, amenazas, violencia y acoso",
  ]],
  ["Estrés relacionado con el trabajo", ["Una actividad laboral que demande un esfuerzo físico excesivo al trabajador"]],
  ["Factores sociales", ["No tener un balance de vida / trabajo."]],
];

export const jsaHazards = hazardDefinitions.map(([name, risks], index) => ({
  number: index + 1,
  name,
  risks: risks.map((text, riskIndex) => ({
    id: `${index + 1}.${riskIndex + 1}`,
    text,
  })),
}));

/**
 * Categorías de peligros que ofrece el selector de riesgos de cada paso en el formulario sin conexión (números de
 * `jsaHazards`): clima extremo, eléctrico, empujar y tirar, espacios confinados, levantamiento y transporte,
 * resbalones/tropezones y caídas, ruido, tareas y herramientas manuales y trabajos en alturas. La lista completa
 * (sección 4) no se recorta.
 */
export const offlineStepHazardNumbers: readonly number[] = [1, 3, 4, 5, 14, 24, 25, 26, 27];

export const jsaRiskIds: string[] = jsaHazards.flatMap((hazard) =>
  hazard.risks.map((risk) => risk.id),
);

export const jsaChecklists = [
  { slug: "scissor_lift", label: "Plataforma elevada tipo tijera" },
  { slug: "scaffold", label: "Andamio" },
  { slug: "welding_machine", label: "Máquina de soldar eléctrica" },
  { slug: "oxyacetylene", label: "Equipos de oxi-acetileno" },
  { slug: "drill", label: "Taladro" },
  { slug: "grinder", label: "Pulidora eléctrica" },
  { slug: "floor_saw", label: "Cortadora de piso" },
  { slug: "hoist", label: "Polipasto" },
  { slug: "slings", label: "Eslingas" },
  { slug: "articulated_platform", label: "Plataforma articulada" },
  { slug: "compressor", label: "Compresor" },
  { slug: "ladder", label: "Escalera" },
  { slug: "concrete_breaker", label: "Rompedor de concreto" },
  { slug: "harness_lifeline", label: "Arnés y línea de vida" },
  { slug: "forklift", label: "Verificación de montacargas" },
] as const;

export const jsaEnvironmental = [
  { slug: "water", label: "Consumo de agua" },
  { slug: "waste", label: "Generación de residuos" },
  { slug: "electricity", label: "Consumo de electricidad" },
  { slug: "spills", label: "Derrames de sustancias químicas o residuos peligrosos" },
  { slug: "emissions", label: "Emisiones a la atmósfera" },
  { slug: "fuel", label: "Consumo de combustibles" },
  { slug: "raw_materials", label: "Materias primas" },
  { slug: "noise", label: "Ruido perimetral" },
] as const;

/** Aprobaciones obligatorias (personas distintas). */
export const jsaApprovalSignatures = [
  {
    key: "executor",
    label: "Responsable del trabajo",
    help: "Persona que dirige, coordina y responde por la ejecución segura del trabajo.",
  },
  {
    key: "operational_manager",
    label: "Responsable del área",
    help: "Persona que tiene a su cargo el lugar donde se realiza el trabajo.",
  },
  { key: "hsea", label: "HSE", help: "" },
] as const;

/** Aprobaciones que se omiten cuando el JSA lo autoriza Field Service con su propia firma. */
export const jsaSelfApprovalSkippedLabel = "No requerida: autorización Field Service";

/**
 * JSA elaborado por alguien con el rol Field Service (FISE). Se fija al crearlo (`selfApprovalFise`) y no
 * depende del rol vigente: asignar o revocar el rol después no cambia el flujo de un JSA existente.
 */
export function is_jsa_self_approved(permit: WorkPermit): boolean {
  return permit.permitTypeSlug === jsaSlug && permit.fields.selfApprovalFise === true;
}

/**
 * Aprobaciones que necesita el JSA para quedar autorizado: las tres normalmente; solo la del responsable
 * del trabajo (firmada por quien lo elaboró) cuando lo autoriza Field Service.
 */
export function get_jsa_required_approvals(permit: WorkPermit): (typeof jsaApprovalSignatures)[number][] {
  return is_jsa_self_approved(permit)
    ? jsaApprovalSignatures.filter((item) => item.key === "executor")
    : [...jsaApprovalSignatures];
}

export function get_participant_key(position: number): string {
  return `participant_${position}`;
}

/** Clave del campo que marca la baja lógica de un participante (conserva su nombre, posición y firma como evidencia). */
export function get_participant_removed_key(position: number): string {
  return `participantRemovedAt_${position}`;
}

/** Participantes del JSA. Por omisión solo los vigentes; con `includeRemoved` también los dados de baja. */
export function get_jsa_participants(permit: WorkPermit, options?: { includeRemoved?: boolean }) {
  const participants: { position: number; name: string; job: string; company: string; removedAt: string | null }[] = [];
  const count = Number(permit.fields.participantCount ?? jsaMaxParticipants);
  for (let position = 1; position <= Math.min(count, 100); position += 1) {
    const name = permit.fields[`participant${position}Name`];
    const removedAt = permit.fields[get_participant_removed_key(position)];
    const isRemoved = typeof removedAt === "string" && Boolean(removedAt);
    if (typeof name === "string" && name && (options?.includeRemoved || !isRemoved)) {
      participants.push({
        position,
        removedAt: isRemoved ? removedAt : null,
        name,
        job: String(permit.fields[`participant${position}Job`] ?? ""),
        company: String(permit.fields[`participant${position}Company`] ?? ""),
      });
    }
  }
  return participants;
}

/** Etiquetas de la etapa de firma del JSA, en el orden en que se recaban. */
const jsaSignatureStageLabels: Record<JsaApprovalKey, string> = {
  executor: "Responsable de tarea",
  operational_manager: "Responsable del área",
  hsea: "HSE",
};

export type JsaApprovalKey = (typeof jsaApprovalSignatures)[number]["key"];

/** Etapa de firma del JSA; `key` sirve para traducirla (`jsa.stages`). */
export interface JsaSignatureStage {
  key: "participants" | JsaApprovalKey;
  label: string;
  detail?: string;
}

/**
 * Etapa de firma pendiente del JSA: primero todos los participantes vigentes, luego
 * responsable de tarea, responsable del área y HSE (solo responsable de tarea si lo autoriza
 * Field Service). `null` cuando ya no falta ninguna firma.
 */
export function get_jsa_signature_stage(permit: WorkPermit): JsaSignatureStage | null {
  const has_signed = (key: string) => permit.signatures.some((signature) => signature.key === key);
  const participants = get_jsa_participants(permit);
  const signedParticipants = participants.filter((participant) => has_signed(get_participant_key(participant.position))).length;
  if (signedParticipants < participants.length) {
    return { key: "participants", label: "Participantes", detail: `${signedParticipants}/${participants.length}` };
  }
  const pending = get_jsa_required_approvals(permit).find((item) => !has_signed(item.key));
  return pending ? { key: pending.key, label: jsaSignatureStageLabels[pending.key] } : null;
}

/** Riesgo residual de un paso que tenía riesgo inaceptable: contramedidas elegidas y P × S recalculados. */
export interface JsaStepResidual {
  probability: number;
  severity: number;
  risk: number;
  measures: JsaCountermeasureId[];
  notes: string;
}

export interface JsaStep {
  number: number;
  description: string;
  hazards: string;
  controls: string;
  probability: number;
  severity: number;
  risk: number;
  /** Solo en pasos con riesgo inicial inaceptable (`requires_residual_risk`); los JSA anteriores no lo tienen. */
  residual: JsaStepResidual | null;
}

/** Campos del riesgo residual de un paso (`step{n}ResidualP`, …). */
export function get_step_residual_field(row: number, part: "P" | "S" | "R" | "Measures" | "Notes"): string {
  return `step${row}Residual${part}`;
}

export function get_jsa_steps(permit: WorkPermit): JsaStep[] {
  const steps: JsaStep[] = [];
  const count = Number(permit.fields.stepCount ?? 0);
  for (let number = 1; number <= count; number += 1) {
    const residualRisk = Number(permit.fields[get_step_residual_field(number, "R")] ?? 0);
    steps.push({
      number,
      description: String(permit.fields[`step${number}Description`] ?? ""),
      hazards: String(permit.fields[`step${number}Hazards`] ?? ""),
      controls: String(permit.fields[`step${number}Controls`] ?? ""),
      probability: Number(permit.fields[`step${number}P`]),
      severity: Number(permit.fields[`step${number}S`]),
      risk: Number(permit.fields[`step${number}R`]),
      residual: residualRisk > 0
        ? {
            probability: Number(permit.fields[get_step_residual_field(number, "P")]),
            severity: Number(permit.fields[get_step_residual_field(number, "S")]),
            risk: residualRisk,
            measures: String(permit.fields[get_step_residual_field(number, "Measures")] ?? "")
              .split(",")
              .filter(is_jsa_countermeasure_id),
            notes: String(permit.fields[get_step_residual_field(number, "Notes")] ?? ""),
          }
        : null,
    });
  }
  return steps;
}

/** Riesgo con el que queda el paso: el residual si se mitigó, si no el inicial. */
export function get_jsa_step_final_risk(step: JsaStep): number {
  return step.residual?.risk ?? step.risk;
}

/** Texto de la columna «Medidas de control» del PDF: agrega el registro del riesgo inaceptable y su riesgo residual. */
export function get_jsa_step_controls_text(step: JsaStep): string {
  if (!step.residual) return step.controls;
  const measures = step.residual.measures
    .map((id) => jsaRiskCountermeasures.find((item) => item.id === id)?.label ?? id)
    .join("; ");
  const notes = step.residual.notes ? ` ${step.residual.notes}` : "";
  return `${step.controls} | Riesgo inicial ${step.risk} (inaceptable). Contramedidas: ${measures}.${notes} Riesgo residual: ${step.residual.risk} (P${step.residual.probability} x S${step.residual.severity}).`;
}

export function get_jsa_selected_risk_ids(permit: WorkPermit): string[] {
  return String(permit.fields.risks ?? "").split(",").filter(Boolean);
}
