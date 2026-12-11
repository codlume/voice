import type { Messages } from "../../catalog.ts";
import type { meetingSettings as source } from "../../settings/meetingSettings.ts";

export const meetingSettings = {
  "meetingSettings.title": "Ajustes de reuniones",
  "meetingSettings.close": "Cerrar ajustes de reuniones",
  "meetingSettings.saveFailed": "No se pudieron guardar los ajustes de reuniones.",
  "meetingSettings.maxLengthTitle": "Duración máxima",
  "meetingSettings.maxLengthDetail":
    "La grabación se detiene al llegar a esta duración. Recibirás un aviso 5 minutos antes.",
  "meetingSettings.silencePromptTitle": "Preguntar tras 10 minutos de silencio",
  "meetingSettings.silencePromptDetail":
    "Comprueba si la reunión ha terminado cuando nadie ha hablado en 10 minutos.",
  "meetingSettings.openSummaryTitle": "Abrir el resumen cuando esté listo",
  "meetingSettings.openSummaryDetail": "Muestra aquí la reunión en cuanto su resumen esté escrito.",
  "meetingSettings.retentionTitle": "Conservar reuniones",
  "meetingSettings.autoFoldersTitle": "Carpetas automáticas",
  "meetingSettings.autoFoldersDetail":
    "Añade una reunión a cada carpeta automática cuya palabra aparezca en su título.",
  "meetingSettings.speakerNamesTitle": "Nombres de quienes hablan",
  "meetingSettings.nameFromCalendarTitle": "Nombrar a quienes hablan desde mi calendario",
  "meetingSettings.nameFromCalendarDetail":
    "Al detener una reunión, Voice lee la lista de invitados del evento del calendario en el que estabas y la usa para nombrar a quienes hablan. Si lo desactivas, Voice deja de leer tu calendario.",
  "meetingSettings.calendarNeedsAccess":
    "Voice necesita acceso a tus calendarios para leer la lista de invitados.",
  "meetingSettings.calendarAllow": "Permitir acceso",
  "meetingSettings.calendarGranted": "Voice lee los invitados del evento que grabas.",
  "meetingSettings.calendarDenied":
    "El acceso al calendario está desactivado para Voice. Actívalo en Ajustes del Sistema.",
  "meetingSettings.calendarOpenSettings": "Abrir Ajustes del Sistema",
  "meetingSettings.calendarUnavailable":
    "Tu organización o Tiempo de uso gestiona el acceso al calendario en este Mac.",
  "meetingSettings.calendarAccessFailed": "No se pudo pedir acceso al calendario.",
  "meetingSettings.peopleDetail":
    "Cambia el nombre de las personas que Voice conoce, u olvida su voz o elimínalas.",
  "meetingSettings.peopleManage": "Gestionar personas",
  "meetingSettings.recognizeVoicesTitle": "Reconocer voces",
  "meetingSettings.recognizeVoicesDetail":
    "Recuerda las voces de las personas que nombras para que las reuniones posteriores puedan nombrarlas. Las huellas de voz se quedan en este Mac y se olvidan al desactivar esta opción.",
  "meetingSettings.shortenTitle": "¿Conservar reuniones durante {period}?",
  "meetingSettings.shortenDescription": {
    one: "Se eliminará {count} reunión más antigua con su transcripción, sus resúmenes y tus ideas. No se puede deshacer.",
    many: "Se eliminarán {count} de reuniones más antiguas con sus transcripciones, sus resúmenes y tus ideas. No se puede deshacer.",
    other:
      "Se eliminarán {count} reuniones más antiguas con sus transcripciones, sus resúmenes y tus ideas. No se puede deshacer.",
  },
  "meetingSettings.shortenConfirm": "Eliminar las antiguas",
} as const satisfies Messages<typeof source>;
