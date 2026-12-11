import type { Messages } from "../catalog.ts";
import type { mainHub as source } from "../en/main-hub.ts";

export const mainHub = {
  historyEntryGone: "Esta transcripción ya no está en tu historial.",
  historySavedDeleteFailed:
    "No se pudo eliminar esta transcripción del historial guardado. Inténtalo de nuevo.",
  historyClearFailed: "No se pudo borrar el historial guardado. Inténtalo de nuevo.",
  historyRetentionFailed: "No se pudo cambiar dónde se guarda tu historial. Inténtalo de nuevo.",
  insightsClearFailed: "No se pudieron borrar las estadísticas. Inténtalo de nuevo.",
  meetingNotesSaveFailed: "No se pudieron guardar tus ideas. Inténtalo de nuevo.",
  meetingRenameFailed: "No se pudo cambiar el nombre de esta reunión. Inténtalo de nuevo.",
  meetingSpeakerRenameFailed:
    "No se pudo cambiar el nombre de este interlocutor. Inténtalo de nuevo.",
  meetingDeleteFailed: "No se pudo eliminar esta reunión. Inténtalo de nuevo.",
  meetingFoldersChangeFailed:
    "No se pudieron cambiar las carpetas de esta reunión. Inténtalo de nuevo.",
  meetingSettingsSaveFailed: "No se pudieron guardar los ajustes de reuniones. Inténtalo de nuevo.",
  meetingExportFailed: "No se pudo guardar el archivo. Prueba en otra ubicación.",
  personChangeFailed: "No se pudo cambiar a esta persona. Inténtalo de nuevo.",
  meetingToggleStart: "Iniciar reunión",
  meetingToggleStop: "Detener reunión",
  meetingToggleWait: "Iniciando reunión…",
  folderNameRequired: "Primero ponle nombre a la carpeta.",
  folderCreateFailed: "No se pudo crear esta carpeta. Inténtalo de nuevo.",
  folderChangeFailed: "No se pudo cambiar esta carpeta. Inténtalo de nuevo.",
  folderDeleteFailed: "No se pudo eliminar esta carpeta. Inténtalo de nuevo.",
  accountUnavailable: "Las cuentas no están disponibles en esta compilación.",
  accountUnavailableDevelopment:
    "Define VOICE_API_URL para iniciar sesión desde una compilación de desarrollo.",
  accountPasteCode: "Pega el código completo que aparece en el navegador.",
  accountSignInBrowserFailed: "No se pudo abrir el navegador para iniciar sesión.",
  accountSignInOffline: "No se pudo conectar con el servidor de Voice. Comprueba tu conexión.",
  accountSignInRejected: "El servidor de Voice no aceptó este inicio de sesión.",
  accountStaleCode:
    "Ese código es de un inicio de sesión anterior. Pega el código que aparece ahora en el navegador.",
  accountSessionEnded: "Tu sesión caducó o se revocó.",
  accountDeleteFailed: "No se pudo eliminar tu cuenta. Inténtalo de nuevo.",
  accountDeleteOffline:
    "No se pudo conectar con Voice. Comprueba tu conexión y vuelve a intentar eliminar tu cuenta.",
  accountDeleteReauth: "Vuelve a iniciar sesión antes de eliminar tu cuenta.",
  accountDeleteCapturing: "Detén la grabación antes de eliminar tu cuenta.",
  accountRevokeFailed:
    "No se pudo cerrar tu sesión anterior. Vuelve a intentarlo antes de eliminar tu cuenta.",
  accountSignedInAsOther: "Iniciaste sesión como {email}, así que Voice no eliminó {otherEmail}.",
  accountStillSignedInAs:
    "Voice tiene la sesión iniciada como {email}, así que no eliminó {otherEmail}.",
  accountNameShape: "El nombre no tenía el formato esperado.",
  accountFirstNameRequired: "Escribe un nombre.",
  accountNameTooLong: "Un nombre puede tener como máximo {max} caracteres.",
  accountNameSignedOut: "Inicia sesión para cambiar tu nombre.",
  accountNameDeleting: "No puedes cambiar tu nombre mientras se elimina la cuenta.",
  accountNameSaving: "Tu nombre aún se está guardando.",
  accountNameSaveFailed: "No se pudo guardar tu nombre. Inténtalo de nuevo.",
  accountNameOffline:
    "No se pudo conectar con Voice. Comprueba tu conexión y vuelve a guardar tu nombre.",
  updateNewTranscript: "Llegó una nueva transcripción. Revísala y luego reinicia.",
  updateTranscriptUnsaved:
    "Tu última transcripción no está guardada en ningún sitio. Cópiala y luego reinicia.",
  updateCheckFailed:
    "No se pudieron buscar actualizaciones. Comprueba tu conexión e inténtalo de nuevo.",
  updateDownloadFailed:
    "No se pudo descargar la actualización. Comprueba tu conexión e inténtalo de nuevo.",
  updateInstallFailed:
    "No se pudo instalar la actualización. Sal de Voice, vuelve a abrirlo e inténtalo de nuevo.",
  updateRestartFailed:
    "Voice no pudo reiniciarse para la actualización. Sal de Voice, vuelve a abrirlo e inténtalo de nuevo.",
  updateNotReady: "No hay ninguna actualización lista para instalar.",
  updateFinishDictation: "Termina el dictado antes de reiniciar Voice.",
  updateRestarting: "Voice se está reiniciando para actualizarse.",
  microphonePermissionDenied:
    "Voice no tiene acceso al micrófono. Actívalo en Ajustes del Sistema > Privacidad y seguridad > Micrófono y vuelve a probar.",
  microphoneDeviceFailed:
    "Voice no pudo abrir este micrófono. Elige otro micrófono o comprueba que esté conectado.",
  microphoneBusy: "Termina de dictar y vuelve a probar.",
  microphoneTestFailed: "La prueba del micrófono falló. Vuelve a probar o elige otro micrófono.",
  microphoneStartFailed: "Voice no pudo iniciar el micrófono. Vuelve a probar.",
  microphoneTestReconnected:
    "La prueba del micrófono se detuvo mientras Voice se volvía a conectar. Vuelve a probar.",
  settingsAssignmentsSaveFailed: "No se pudieron guardar estas asignaciones de apps.",
  settingsSaveRejected: "No se pudieron guardar estos ajustes.",
  settingsInstalledAppsFailed: "El proceso auxiliar no mostró las apps instaladas.",
  notepadWindowTitle: "Bloc de notas de la reunión",
} as const satisfies Messages<typeof source>;
