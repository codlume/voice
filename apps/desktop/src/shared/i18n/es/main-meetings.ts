import type { Messages } from "../catalog.ts";
import type { mainMeetings as source } from "../en/main-meetings.ts";

export const mainMeetings = {
  meetingGone: "Esta reunión ya no está en este Mac.",
  meetingNotRecording: "La reunión no se está grabando.",
  meetingCannotResume: "Esta reunión no se puede reanudar ahora.",
  meetingNoLongerKeepable: "Esta reunión ya no pide que se conserve.",
  meetingNoLongerDiscardable: "Esta reunión ya no se puede descartar.",
  meetingSummaryNotNow: "Ahora no se puede escribir un resumen.",
  meetingNoAudioToRetranscribe: "No hay audio guardado para volver a transcribir.",
  meetingNoAudioToDelete: "No hay audio guardado para eliminar.",
  meetingAudioDeleteFailed: "No se pudo eliminar el audio. Inténtalo de nuevo.",
  meetingStartFailed: "No se pudo iniciar la grabación. Revisa tu micrófono e inténtalo de nuevo.",
  meetingReconnecting: "Voice se está volviendo a conectar. Inténtalo de nuevo.",
  meetingStopOtherFirst: "Primero detén la otra reunión.",
  meetingOldAudioClearFailed:
    "Voice no pudo borrar el audio antiguo de esta reunión. Inténtalo de nuevo.",
  meetingCannotNow: "Esto no se puede hacer ahora.",
  meetingAlreadyLive: "Ya hay una reunión grabándose o en pausa.",
  meetingDidNotStart: "La grabación no se inició.",
  meetingStillStarting: "La reunión aún se está iniciando.",
  meetingMicNotAllowed: "Voice no tiene permiso para grabar el micrófono.",
  meetingSystemAudioNotAllowed: "Voice no tiene permiso para grabar el audio del sistema.",
  meetingMicStopped: "El micrófono se detuvo.",
  meetingSystemAudioStopped: "El audio del sistema se detuvo.",
  meetingDidNotStartRetry: "La grabación no se inició. Inténtalo de nuevo.",
  meetingHelperStopped: "El proceso auxiliar de audio de Voice se detuvo. Inténtalo de nuevo.",
  summaryTooShort: "La reunión fue demasiado corta para resumirla.",
  summaryNoTranscript: "No hay ninguna transcripción que resumir.",
  summaryModelUnavailable: "Descarga el modelo de resúmenes e inténtalo de nuevo.",
  summaryTimedOut: "El resumen tardó demasiado.",
  summaryRejected: "El modelo de resúmenes no dio ningún resumen útil.",
  summaryModelStopped: "El modelo de resúmenes se detuvo.",
  transformSelectionFailed: "No se pudo leer la selección",
  transformTimedOut: "La transformación tardó demasiado. Texto sin cambios",
  transformRejected: "La transformación no dio ningún resultado útil. Texto sin cambios",
  transformModelStopped: "El modelo de transformación se detuvo. Texto sin cambios",
  transformNoLast: "No hay ninguna última transformación que copiar.",
  transformFallbackName: "Transformación",
  transformClosing: "Voice se está cerrando.",
  transformModelNotInstalled: "El modelo de transformación no está instalado.",
  cleanupEngineStopped: "El modelo de limpieza se detuvo de forma inesperada.",
  transformEngineStopped: "El modelo de transformación se detuvo de forma inesperada.",
  noticeAudioStopped:
    "Dejó de llegar audio, así que la reunión está en pausa. Reanúdala para seguir grabando.",
  noticeMicNotAllowed:
    "Voice ya no tiene permiso para grabar el micrófono, así que la reunión está en pausa. Reanúdala para seguir grabando.",
  noticeSystemAudioNotAllowed:
    "Voice ya no tiene permiso para grabar el audio del sistema, así que la reunión está en pausa. Reanúdala para seguir grabando.",
  noticeMicStopped:
    "El micrófono se detuvo, así que la reunión está en pausa. Reanúdala para seguir grabando.",
  noticeSystemAudioStopped:
    "El audio del sistema se detuvo, así que la reunión está en pausa. Reanúdala para seguir grabando.",
  noticeSystemAudioDenied:
    "Voice no tiene permiso para grabar el audio del sistema, así que esta reunión solo graba tu micrófono.",
  noticeSystemAudioFailed:
    "No se pudo grabar el audio del sistema, así que esta reunión solo graba tu micrófono.",
  noticeRestartBlocked:
    "Hay una reunión en curso, así que Voice no se reinició. Detén la reunión y luego reinicia para instalar la actualización.",
  noticeMaxLengthReached: "La grabación se detuvo al llegar a la duración máxima.",
  noticeSilenceStopped: "La grabación se detuvo tras 10 minutos sin voz.",
  noticeAtMaxLength: "Esta reunión ha llegado a su duración máxima y no puede grabar más.",
  noticeFinalPassNoSpeakerModels:
    "La detección de interlocutores no está descargada, así que no se pudo crear la transcripción final. Descárgala en Configurar Reuniones e inténtalo de nuevo. Se conservan la transcripción en directo y el audio.",
  noticeFinalPassFailed:
    "No se pudo crear la transcripción final. Se conserva la transcripción en directo, y también el audio hasta que lo vuelvas a intentar o lo elimines.",
  noticeAudioDeleteFailed:
    "Voice no pudo eliminar el audio de esta reunión. Usa Eliminar audio para volver a intentarlo. Voice también lo vuelve a intentar cada vez que se abre.",
  noticeSummaryFailed: "No se pudo escribir el resumen.",
  noticeSummaryReady: "Tu resumen está listo.",
} as const satisfies Messages<typeof source>;
