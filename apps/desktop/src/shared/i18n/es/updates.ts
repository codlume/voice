import type { Messages } from "../catalog.ts";
import type { updates as source } from "../en/updates.ts";

export const updates = {
  updatesIdle: "Las actualizaciones se buscan automáticamente",
  updatesChecking: "Buscando actualizaciones…",
  updatesCurrent: "Voice está actualizado",
  updatesAvailable: "La versión {version} está disponible",
  updatesDownloading: "Descargando {version} · {percent} %",
  updatesReady: "La versión {version} está lista para instalarse",
  updatesInstalling: "Instalando {version}…",
  updatesDownload: "Descargar {version}",
  updatesRestartToInstall: "Reiniciar para instalar {version}",
  updatesCheck: "Buscar actualizaciones",
  updatesFinishDictation: "Termina el dictado antes de reiniciar",
  updatesRestart: "Reiniciar",
  updatesCopyAndRestart: "Copiar transcripción y reiniciar",
  updatesRestartTitle: "¿Reiniciar Voice para instalar la actualización?",
  updatesRestartDescription: "Voice se cerrará y volverá a abrirse con la versión descargada.",
  updatesRestartHistorySaved:
    "Voice se cerrará y volverá a abrirse con la versión descargada. Tu historial está guardado en este Mac, así que tus transcripciones seguirán ahí.",
  updatesRestartHistoryInMemory:
    "Tu historial solo se conserva hasta que Voice se cierre. Copia tu última transcripción al portapapeles antes de reiniciar. Esto reemplaza el contenido actual del portapapeles.",
  updatesRestartHistoryUnsaved:
    "No se pudo guardar tu historial en este Mac. Copia tu última transcripción al portapapeles antes de reiniciar. Esto reemplaza el contenido actual del portapapeles.",
  updatesActionFailed: "Falló la acción de actualización. Inténtalo de nuevo.",
  updatesFailed: "Error al actualizar",
  updatesWhatsChanged: "Novedades",
  updatesEarlierReleases: "Y versiones anteriores",
  updatesViewOnGitHub: "Ver versión en GitHub",
} as const satisfies Messages<typeof source>;
