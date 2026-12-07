/**
 * Textos de la interfaz en español (idioma base). Cada clave nueva se agrega aquí y en `en.ts`: el tipo
 * `Messages` hace que la compilación falle si a un idioma le falta o le sobra una clave.
 * Sintaxis ICU: `{name}` para valores, `{count, plural, ...}` para plurales y `<strong>...</strong>` para texto enriquecido.
 */
export const es = {
  language: {
    label: "Idioma",
    switchTo: "Cambiar el idioma a {language}",
  },
  common: {
    appName: "Gestión HSEA",
    appNameAccent: "Contratistas",
    appTitle: "Plataforma de gestión digital HSEA",
    appDescription: "Permisos de trabajo y control de contratistas",
    loading: "Cargando…",
    skipToContent: "Saltar al contenido",
    signOut: "Salir",
    employeeDetail: "Empleado {employeeNumber}",
    pendingBadge: "pendientes",
  },
  nav: {
    label: "Navegación principal",
    menu: "Menú",
    home: "Inicio",
  },
  modules: {
    "permisos-trabajo": {
      title: "Permisos de trabajo",
      description: "Solicitud, autorización y cierre de permisos por tipo.",
    },
    administracion: {
      title: "Administración",
      description: "Roles, cargos de área y proveedores.",
    },
    contratistas: {
      title: "Control de contratistas",
      description: "Personal y documentación de cada proveedor.",
    },
    "mis-documentos": {
      title: "Mi documentación",
      description: "Consulta tus documentos y el estatus de tu semáforo.",
    },
  },
  home: {
    title: "Inicio",
    greeting: "Hola, <strong>{name}</strong>. Elige a dónde quieres ir.",
    noModules: "Tu usuario aún no tiene módulos asignados. Pide a HSEA que te asigne un rol.",
    pendingTitle: "Pendientes de mi firma",
    pendingNone: "No tienes permisos esperando tu firma.",
    pendingCount: "{count, plural, one {# permiso espera tu firma.} other {# permisos esperan tu firma.}}",
    scanTitle: "Escanear accesos",
    scanDescription: "Escanea el QR de un colaborador para registrar su entrada o salida.",
    accessQrTitle: "QR de Acceso",
    accessQrDescription: "Muestra tu código QR para entrar a planta.",
  },
  login: {
    platform: "Plataforma HSEA",
    accessType: "Tipo de acceso",
    employeeTab: "Empleado TFS",
    providerTab: "Proveedor",
    username: "Usuario",
    password: "Contraseña",
    employeeNumber: "Número de empleado",
    submit: "Entrar",
    submitting: "Entrando…",
    registerCompany: "Registrar mi empresa",
    throttled: "Demasiados intentos fallidos. Intenta de nuevo en {wait}.",
    waitSeconds: "{count, plural, one {# segundo} other {# segundos}}",
    waitMinutes: "{count, plural, one {# minuto} other {# minutos}}",
    errors: {
      required: "Completa todos los campos.",
      invalid_employee: "El número de empleado no es válido o el empleado está inactivo.",
      invalid_credentials: "Usuario o contraseña incorrectos.",
      locked: "Cuenta bloqueada por intentos fallidos. Intenta de nuevo en unos minutos.",
      inactive: "Tu cuenta está inactiva. Contacta a HSEA.",
      suspended: "Tu empresa está suspendida. Contacta a HSEA.",
    },
  },
  push: {
    title: "Notificaciones",
    panelLabel: "Notificaciones de firmas",
    states: {
      loading: "Notificaciones",
      unsupported: "Notificaciones no disponibles",
      ios_install: "Notificaciones: instala la app",
      denied: "Notificaciones bloqueadas",
      off: "Notificaciones desactivadas",
      on: "Notificaciones activadas",
    },
    checking: "Revisando este dispositivo…",
    unsupported: "Este navegador no admite notificaciones push. Usa Chrome, Edge o Safari actualizados.",
    denied:
      "Bloqueaste las notificaciones para este sitio. Permítelas en la configuración del navegador (o del teléfono) y vuelve a abrir la app.",
    offDescription: "Recibe un aviso en este dispositivo cuando un permiso necesite tu firma o cambie de estado.",
    enable: "Activar notificaciones",
    enabling: "Activando…",
    onDescription: "Las notificaciones están activadas en este dispositivo.",
    disable: "Desactivar en este dispositivo",
    disabling: "Desactivando…",
    errorRegister: "No se pudo registrar este dispositivo. Intenta de nuevo.",
    errorEnable: "No se pudieron activar las notificaciones en este dispositivo.",
    errorDisable: "No se pudieron desactivar las notificaciones.",
  },
  installTutorial: {
    intro: "En iPhone los avisos solo llegan si la app está en tu pantalla de inicio.",
    stepOfTotal: "Paso {step} de {total}: {title}",
    stepsLabel: "Pasos del tutorial",
    goToStep: "Ir al paso {step}: {title}",
    requirement: "Requiere iOS 16.4 o posterior.",
    shareTitle: "Toca Compartir",
    shareText:
      "Abre esta página en <strong>Safari</strong> y toca el botón <strong>Compartir</strong> (el cuadro con la flecha hacia arriba) en la barra de abajo.",
    addTitle: "Agregar a pantalla de inicio",
    addText: "Desliza el menú y elige <strong>Agregar a pantalla de inicio</strong>; después toca <strong>Agregar</strong>.",
    openTitle: "Abre la app desde el ícono",
    openText: "Cierra Safari, abre la app desde el ícono nuevo y activa aquí las notificaciones.",
  },
};

export type Messages = typeof es;
