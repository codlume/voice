import type { Messages } from "../catalog.ts";
import type { mainApp as source } from "../en/main-app.ts";

export const mainApp = {
  menuView: "Visualización",
  menuActualSize: "Tamaño real",
  menuZoomIn: "Ampliar",
  menuZoomOut: "Reducir",
  trayAllowAccessibility: "Atajo desactivado: permitir Accesibilidad…",
  trayAllowMicrophone: "Micrófono desactivado: permitir acceso…",
  traySignIn: "Iniciar sesión en Voice…",
  trayOpenVoice: "Abrir Voice",
  trayCopyLastTranscript: "Copiar la última transcripción",
  trayDownloadUpdate: "Descargar actualización…",
  trayRestartToUpdate: "Reiniciar para actualizar…",
  trayCheckForUpdates: "Buscar actualizaciones…",
  trayQuit: "Salir",
  updateFailedTitle: "Actualización de Voice",
  updateFailedReopening:
    "No se pudo instalar la actualización. Voice volverá a abrir su versión actual para que puedas seguir dictando y volver a intentarlo.",
  updateStillStopping:
    "Voice aún se está cerrando. Sal de Voice y vuelve a abrirlo antes de actualizar.",
  updateStopFailed:
    "Voice no pudo cerrarse de forma segura. Sal de Voice y vuelve a abrirlo antes de actualizar.",
  appRestarting: "Voice se está reiniciando.",
  appClosing: "Voice se está cerrando.",
  microphonesReconnecting:
    "Los micrófonos no están disponibles mientras Voice se vuelve a conectar.",
  microphonesListFailed:
    "No se pudieron listar los micrófonos. Vuelve a abrir Voice para intentarlo de nuevo.",
  settingSaveFailed: "No se pudo guardar este ajuste. Inténtalo de nuevo.",
  modelUninstallLoadingAsr: "Espera a que el modelo de voz termine de cargarse.",
  modelUninstallLoadingCleanup: "Espera a que el modelo de limpieza termine de cargarse.",
  modelUninstallLoadingTransform: "Espera a que el modelo de transformación termine de cargarse.",
  modelUninstallWhileDictating: "Termina de dictar y luego desinstala el modelo de voz.",
  modelUninstallWhileTransforming:
    "Termina la transformación y luego desinstala el modelo de transformación.",
  updatesDisabledDevelopment:
    "Las actualizaciones están desactivadas en las compilaciones de desarrollo.",
  updatesUnavailable: "Las actualizaciones no están disponibles en esta compilación.",
  asrLoadFailed: "No se pudo cargar el modelo de voz",
  cleanupLoadFailed: "No se pudo cargar el modelo de limpieza",
  sessionAsrMissing: "Primero configura el modelo de voz en Voice",
  sessionAsrDownloading: "El modelo de voz aún se está descargando",
  sessionHelperStopped: "El proceso auxiliar de Voice se detuvo",
  sessionHelperTimeout: "El proceso auxiliar de Voice no respondió",
  sessionTranscribeGaveUp: "La transcripción no terminó",
  sessionMicrophoneFailed: "No se pudo usar el micrófono",
  sessionCaptureFailed: "No se pudo iniciar el dictado",
} as const satisfies Messages<typeof source>;
