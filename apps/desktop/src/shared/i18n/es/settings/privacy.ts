import type { Messages } from "../../catalog.ts";
import type { privacy as source } from "../../settings/privacy.ts";

export const privacy = {
  "privacy.retentionMemory": "Hasta salir",
  "privacy.retentionDay": "24 horas",
  "privacy.retentionMonth": "30 días",
  "privacy.retentionForever": "Siempre",
  "privacy.olderLossTitle": "¿Conservar el historial durante {period}?",
  "privacy.olderLossDescription": {
    one: "Se eliminará {count} transcripción más antigua de tu historial. No se puede deshacer.",
    many: "Se eliminarán {count} de transcripciones más antiguas de tu historial. No se puede deshacer.",
    other:
      "Se eliminarán {count} transcripciones más antiguas de tu historial. No se puede deshacer.",
  },
  "privacy.olderLossConfirm": "Eliminar las antiguas",
  "privacy.savedLossTitle": "¿Conservar el historial solo hasta que salgas de Voice?",
  "privacy.savedLossDescription": {
    one: "Se eliminará ahora {count} transcripción guardada de este Mac. Inicio la mostrará hasta que salgas de Voice. No se puede deshacer.",
    many: "Se eliminarán ahora {count} de transcripciones guardadas de este Mac. Inicio las mostrará hasta que salgas de Voice. No se puede deshacer.",
    other:
      "Se eliminarán ahora {count} transcripciones guardadas de este Mac. Inicio las mostrará hasta que salgas de Voice. No se puede deshacer.",
  },
  "privacy.savedLossConfirm": "Eliminar de este Mac",
  "privacy.diagnosticsSection": "Diagnóstico",
  "privacy.diagnosticsTitle": "Compartir informes de fallos",
  "privacy.diagnosticsDetail":
    "Envía fallos, tiempos de dictado y eventos de la app, como un reinicio del proceso auxiliar o una limpieza fallida. Nunca envía tus palabras, el audio, el portapapeles ni la app en la que dictas. Si lo activas, se aplica la próxima vez que se abra Voice. Si lo desactivas, deja de enviar al instante.",
  "privacy.meetingsSection": "Reuniones",
  "privacy.keepMeetingsTitle": "Conservar reuniones",
  "privacy.readingMeetings": "Leyendo tus reuniones…",
  "privacy.meetingSettingsButton": "Ajustes de reuniones…",
  "privacy.insightsSection": "Estadísticas",
  "privacy.clearInsightsTitle": "Borrar estadísticas",
  "privacy.clearInsightsDetail":
    "Elimina de este Mac tus recuentos de palabras, ritmo, correcciones, rachas y uso de apps. Tu diccionario y tus fragmentos se mantienen.",
  "privacy.clearButton": "Borrar…",
  "privacy.clearInsightsConfirmTitle": "¿Borrar estadísticas?",
  "privacy.clearInsightsConfirmDescription":
    "Tus palabras, ritmo, correcciones, rachas y uso de apps vuelven a empezar de cero. No se puede deshacer.",
  "privacy.clearConfirm": "Borrar",
  "privacy.clearInsightsFailed": "No se pudieron borrar las estadísticas.",
  "privacy.historySection": "Historial",
  "privacy.keepHistoryTitle": "Conservar historial",
  "privacy.keepHistoryDetail":
    "Tus transcripciones en Inicio. El historial guardado se queda en este Mac. El audio nunca se guarda.",
  "privacy.changeRetentionFailed": "No se pudo cambiar dónde se guarda tu historial.",
  "privacy.clearHistoryTitle": "Borrar historial",
  "privacy.clearHistoryDetail":
    "Elimina todas las transcripciones de tu historial, en memoria y en este Mac.",
  "privacy.clearHistoryConfirmTitle": "¿Borrar historial?",
  "privacy.clearHistoryConfirmDescription":
    "Se eliminarán todas las transcripciones de tu historial. No se puede deshacer.",
  "privacy.clearHistoryFailed": "No se pudo borrar el historial.",
} as const satisfies Messages<typeof source>;
