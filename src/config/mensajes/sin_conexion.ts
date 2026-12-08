/** Textos del trabajo sin conexión (Field Service). ES es la base; EN lleva la misma forma. */
export const sinConexionEs = {
  offline: {
    form: {
      title: "JSA sin conexión",
      subtitle: "Se guarda en este dispositivo y se sube solo cuando haya conexión. El folio definitivo se asigna al subirlo.",
      save: "Guardar para subir",
      saving: "Guardando…",
      errorIncomplete: "Faltan datos del JSA o hay pasos incompletos. Revisa el encabezado, las preguntas de permisos y los pasos del trabajo.",
      errorNoParticipant: "Elige al menos un participante.",
      errorSave: "No se pudo guardar en este dispositivo. Libera espacio e intenta de nuevo.",
      certTitle: "Certificaciones faltantes",
      certBody:
        "El trabajo requiere permiso y los siguientes colaboradores de contratista no tienen las certificaciones necesarias (según los datos descargados y la fecha de captura). Cambia al participante o pide al contratista que cargue y valide su documentación. No se perdió nada de lo capturado.",
      understood: "Entendido",
      participantsEditHint: "Vuelve a elegir a los participantes: por seguridad no se conservan al reeditar.",
      draftRestored: "Se recuperó un borrador guardado en este dispositivo.",
      discardDraft: "Descartar borrador",
    },
  },
};

export const sinConexionEn: typeof sinConexionEs = {
  offline: {
    form: {
      title: "Offline JSA",
      subtitle: "It is saved on this device and uploaded only when there is a connection. The final folio is assigned on upload.",
      save: "Save to upload",
      saving: "Saving…",
      errorIncomplete: "The JSA has missing data or incomplete steps. Check the header, the permit questions and the job steps.",
      errorNoParticipant: "Choose at least one participant.",
      errorSave: "It could not be saved on this device. Free up space and try again.",
      certTitle: "Missing certifications",
      certBody:
        "The job requires a permit and the following contractor workers do not have the required certifications (based on the downloaded data and the capture date). Change the participant or ask the contractor to upload and validate their documents. Nothing you entered was lost.",
      understood: "Understood",
      participantsEditHint: "Choose the participants again: for safety they are not kept when editing.",
      draftRestored: "A draft saved on this device was restored.",
      discardDraft: "Discard draft",
    },
  },
};
