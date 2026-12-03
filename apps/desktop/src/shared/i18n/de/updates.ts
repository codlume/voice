import type { Messages } from "../catalog.ts";
import type { updates as source } from "../en/updates.ts";

export const updates = {
  updatesIdle: "Updates werden automatisch gesucht",
  updatesChecking: "Suche nach Updates …",
  updatesCurrent: "Voice ist auf dem neuesten Stand",
  updatesAvailable: "Version {version} ist verfügbar",
  updatesDownloading: "{version} wird geladen · {percent} %",
  updatesReady: "Version {version} kann installiert werden",
  updatesInstalling: "{version} wird installiert …",
  updatesDownload: "{version} laden",
  updatesRestartToInstall: "Neu starten und {version} installieren",
  updatesCheck: "Nach Updates suchen",
  updatesFinishDictation: "Beende vor dem Neustart dein Diktat",
  updatesRestart: "Neu starten",
  updatesCopyAndRestart: "Transkript kopieren und neu starten",
  updatesRestartTitle: "Voice neu starten, um das Update zu installieren?",
  updatesRestartDescription: "Voice wird beendet und mit der geladenen Version neu geöffnet.",
  updatesRestartHistorySaved:
    "Voice wird beendet und mit der geladenen Version neu geöffnet. Dein Verlauf ist auf diesem Mac gespeichert, deine Transkripte bleiben also erhalten.",
  updatesRestartHistoryInMemory:
    "Dein Verlauf bleibt nur erhalten, bis Voice beendet wird. Kopiere vor dem Neustart dein letztes Transkript in die Zwischenablage. Das ersetzt den aktuellen Inhalt der Zwischenablage.",
  updatesRestartHistoryUnsaved:
    "Dein Verlauf konnte nicht auf diesem Mac gespeichert werden. Kopiere vor dem Neustart dein letztes Transkript in die Zwischenablage. Das ersetzt den aktuellen Inhalt der Zwischenablage.",
  updatesActionFailed: "Die Update-Aktion ist fehlgeschlagen. Versuche es erneut.",
  updatesFailed: "Update fehlgeschlagen",
  updatesWhatsChanged: "Was ist neu",
  updatesEarlierReleases: "Und frühere Versionen",
  updatesViewOnGitHub: "Version auf GitHub ansehen",
} as const satisfies Messages<typeof source>;
