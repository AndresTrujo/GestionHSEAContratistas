/**
 * Textos del riesgo residual del JSA (`jsa.residual`): bloqueo de «Crear JSA» con riesgo inaceptable, contramedidas
 * sugeridas, captura del riesgo residual por paso y su registro en el detalle y el resumen.
 */
export const residualRiskJsaEs = {
  sectionTitle: "Riesgo residual",
  sectionHint:
    "El riesgo de este paso es inaceptable (R ≥ 12). Elige las contramedidas que aplicarás y recalcula P y S con ellas: el riesgo residual debe quedar por debajo de 12. El riesgo inicial queda registrado en el JSA.",
  measuresLegend: "Contramedidas aplicadas",
  notes: "Detalle de las medidas (opcional)",
  residualEmpty: "Riesgo residual: —",
  residualValue: "Riesgo residual: {risk} · {level}",
  needsScale: "Recalcula P y S con las contramedidas aplicadas.",
  needsMeasure: "Elige al menos una contramedida o describe la medida aplicada.",
  stillUnacceptable: "El riesgo residual sigue siendo inaceptable: agrega controles o recalcula P y S.",
  probabilitySr: " (probabilidad residual)",
  severitySr: " (severidad residual)",
  modalTitle: "Riesgo inaceptable",
  modalBody:
    "Necesitas establecer controles para mitigar el riesgo de uno o más pasos en tu JSA ({count, plural, one {paso} other {pasos}} {steps}).",
  modalInstructions:
    "En cada paso marcado, elige las contramedidas que aplicarás y recalcula el riesgo residual. Después podrás continuar.",
  goToStep: "Ir al paso {number}",
  understood: "Entendido",
  countermeasuresTitle: "Contramedidas para mitigar un riesgo inaceptable:",
  countermeasuresNote:
    "Estos son controles administrativos-manual limitativos aplicables para la reducción de un riesgo inaceptable.",
  countermeasures: {
    specificPpe: "Uso de EPP específico para la actividad (ERA, arnés, otros).",
    mechanicalLifting: "Buscar un medio mecánico para izaje.",
    replaceTool: "Sustituir la herramienta o equipo para la tarea.",
    workRhythm: "Establecer ritmo de trabajo (ej. 30-15, 45-15, 50-10 minutos de trabajo-descanso).",
    extraPerson: "Solicitar apoyo de otra persona.",
  },
  floatingButton: "Contramedidas",
  floatingOpen: "Ver las contramedidas para riesgo inaceptable",
  close: "Cerrar",
  submitBlocked: "Hay pasos con riesgo inaceptable sin mitigar",
  errorUnmitigated:
    "Uno o más pasos tienen riesgo inaceptable (R ≥ 12) sin riesgo residual. Elige las contramedidas y recalcula P y S para continuar.",
  tableResidual: "Riesgo residual",
  initialUnacceptable: "Riesgo inicial inaceptable ({risk})",
  residualScale: "P{probability} × S{severity}",
  measuresLabel: "Contramedidas:",
  noticeTitle: "Riesgo inaceptable mitigado",
  noticeBody:
    "{count, plural, one {El paso {steps} tenía} other {Los pasos {steps} tenían}} un riesgo inaceptable. Se establecieron contramedidas y se recalculó el riesgo residual.",
  maxResidual: "Riesgo residual máximo {risk} · {level}",
};

export const residualRiskJsaEn: typeof residualRiskJsaEs = {
  sectionTitle: "Residual risk",
  sectionHint:
    "This step's risk is unacceptable (R ≥ 12). Choose the countermeasures you will apply and recalculate P and S with them: the residual risk must be below 12. The initial risk stays recorded in the JSA.",
  measuresLegend: "Countermeasures applied",
  notes: "Details of the measures (optional)",
  residualEmpty: "Residual risk: —",
  residualValue: "Residual risk: {risk} · {level}",
  needsScale: "Recalculate P and S with the countermeasures applied.",
  needsMeasure: "Choose at least one countermeasure or describe the measure applied.",
  stillUnacceptable: "The residual risk is still unacceptable: add controls or recalculate P and S.",
  probabilitySr: " (residual probability)",
  severitySr: " (residual severity)",
  modalTitle: "Unacceptable risk",
  modalBody:
    "You need to set controls to mitigate the risk of one or more steps in your JSA ({count, plural, one {step} other {steps}} {steps}).",
  modalInstructions:
    "In each flagged step, choose the countermeasures you will apply and recalculate the residual risk. Then you can continue.",
  goToStep: "Go to step {number}",
  understood: "Got it",
  countermeasuresTitle: "Countermeasures to mitigate an unacceptable risk:",
  countermeasuresNote:
    "These are limiting administrative-manual controls that apply to reducing an unacceptable risk.",
  countermeasures: {
    specificPpe: "Use PPE specific to the activity (SCBA, harness, others).",
    mechanicalLifting: "Find a mechanical means for lifting.",
    replaceTool: "Replace the tool or equipment for the task.",
    workRhythm: "Set a work rhythm (e.g. 30-15, 45-15, 50-10 minutes of work-rest).",
    extraPerson: "Ask another person for support.",
  },
  floatingButton: "Countermeasures",
  floatingOpen: "See the countermeasures for unacceptable risk",
  close: "Close",
  submitBlocked: "Some steps have an unmitigated unacceptable risk",
  errorUnmitigated:
    "One or more steps have an unacceptable risk (R ≥ 12) without a residual risk. Choose the countermeasures and recalculate P and S to continue.",
  tableResidual: "Residual risk",
  initialUnacceptable: "Initial risk unacceptable ({risk})",
  residualScale: "P{probability} × S{severity}",
  measuresLabel: "Countermeasures:",
  noticeTitle: "Unacceptable risk mitigated",
  noticeBody:
    "{count, plural, one {Step {steps} had} other {Steps {steps} had}} an unacceptable risk. Countermeasures were set and the residual risk was recalculated.",
  maxResidual: "Highest residual risk {risk} · {level}",
};
