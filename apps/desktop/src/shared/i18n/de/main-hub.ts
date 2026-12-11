import type { Messages } from "../catalog.ts";
import type { mainHub as source } from "../en/main-hub.ts";

export const mainHub = {
  historyEntryGone: "Dieses Transkript ist nicht mehr in deinem Verlauf.",
  historySavedDeleteFailed:
    "Dieses Transkript konnte nicht aus dem gespeicherten Verlauf gelöscht werden. Versuche es erneut.",
  historyClearFailed: "Der gespeicherte Verlauf konnte nicht gelöscht werden. Versuche es erneut.",
  historyRetentionFailed:
    "Die Aufbewahrung deines Verlaufs konnte nicht geändert werden. Versuche es erneut.",
  insightsClearFailed: "Die Statistik konnte nicht gelöscht werden. Versuche es erneut.",
  meetingNotesSaveFailed: "Deine Gedanken konnten nicht gespeichert werden. Versuche es erneut.",
  meetingRenameFailed: "Dieses Meeting konnte nicht umbenannt werden. Versuche es erneut.",
  meetingSpeakerRenameFailed: "Dieser Sprecher konnte nicht umbenannt werden. Versuche es erneut.",
  meetingDeleteFailed: "Dieses Meeting konnte nicht gelöscht werden. Versuche es erneut.",
  meetingFoldersChangeFailed:
    "Die Ordner dieses Meetings konnten nicht geändert werden. Versuche es erneut.",
  meetingSettingsSaveFailed:
    "Die Meeting-Einstellungen konnten nicht gespeichert werden. Versuche es erneut.",
  meetingExportFailed: "Die Datei konnte nicht gesichert werden. Versuche einen anderen Ort.",
  personChangeFailed: "Diese Person konnte nicht geändert werden. Versuche es erneut.",
  meetingToggleStart: "Meeting starten",
  meetingToggleStop: "Meeting beenden",
  meetingToggleWait: "Meeting startet …",
  folderNameRequired: "Gib dem Ordner zuerst einen Namen.",
  folderCreateFailed: "Dieser Ordner konnte nicht erstellt werden. Versuche es erneut.",
  folderChangeFailed: "Dieser Ordner konnte nicht geändert werden. Versuche es erneut.",
  folderDeleteFailed: "Dieser Ordner konnte nicht gelöscht werden. Versuche es erneut.",
  accountUnavailable: "Konten sind in diesem Build nicht verfügbar.",
  accountUnavailableDevelopment:
    "Setze VOICE_API_URL, um dich in einem Entwicklungs-Build anzumelden.",
  accountPasteCode: "Füge den vollständigen Code aus dem Browser ein.",
  accountSignInBrowserFailed: "Dein Browser konnte für die Anmeldung nicht geöffnet werden.",
  accountSignInOffline: "Der Voice-Server ist nicht erreichbar. Prüfe deine Verbindung.",
  accountSignInRejected: "Der Voice-Server hat diese Anmeldung nicht akzeptiert.",
  accountStaleCode:
    "Dieser Code stammt von einer früheren Anmeldung. Füge den Code ein, der jetzt im Browser angezeigt wird.",
  accountSessionEnded: "Deine Anmeldung ist abgelaufen oder wurde widerrufen.",
  accountDeleteFailed: "Dein Konto konnte nicht gelöscht werden. Versuche es erneut.",
  accountDeleteOffline:
    "Voice ist nicht erreichbar. Prüfe deine Verbindung und versuche erneut, dein Konto zu löschen.",
  accountDeleteReauth: "Melde dich erneut an, bevor du dein Konto löschst.",
  accountDeleteCapturing: "Beende die Aufnahme, bevor du dein Konto löschst.",
  accountRevokeFailed:
    "Deine vorherige Anmeldung konnte nicht beendet werden. Versuche es erneut, bevor du dein Konto löschst.",
  accountSignedInAsOther:
    "Du hast dich als {email} angemeldet, daher hat Voice {otherEmail} nicht gelöscht.",
  accountStillSignedInAs:
    "Voice ist als {email} angemeldet und hat {otherEmail} daher nicht gelöscht.",
  accountNameShape: "Der Name hatte nicht das erwartete Format.",
  accountFirstNameRequired: "Gib einen Vornamen ein.",
  accountNameTooLong: "Ein Name darf höchstens {max} Zeichen lang sein.",
  accountNameSignedOut: "Melde dich an, um deinen Namen zu ändern.",
  accountNameDeleting: "Während dein Konto gelöscht wird, kann dein Name nicht geändert werden.",
  accountNameSaving: "Dein Name wird noch gespeichert.",
  accountNameSaveFailed: "Dein Name konnte nicht gespeichert werden. Versuche es erneut.",
  accountNameOffline:
    "Voice ist nicht erreichbar. Prüfe deine Verbindung und speichere deinen Namen erneut.",
  updateNewTranscript: "Ein neues Transkript ist eingegangen. Prüfe es und starte dann neu.",
  updateTranscriptUnsaved:
    "Dein letztes Transkript ist nirgends gespeichert. Kopiere es und starte dann neu.",
  updateCheckFailed:
    "Es konnte nicht nach Updates gesucht werden. Prüfe deine Verbindung und versuche es erneut.",
  updateDownloadFailed:
    "Das Update konnte nicht geladen werden. Prüfe deine Verbindung und versuche es erneut.",
  updateInstallFailed:
    "Das Update konnte nicht installiert werden. Beende Voice, öffne es erneut und versuche es noch einmal.",
  updateRestartFailed:
    "Voice konnte für das Update nicht neu starten. Beende Voice, öffne es erneut und versuche es noch einmal.",
  updateNotReady: "Es ist kein Update zur Installation bereit.",
  updateFinishDictation: "Beende dein Diktat, bevor du Voice neu startest.",
  updateRestarting: "Voice wird für ein Update neu gestartet.",
  microphonePermissionDenied:
    "Voice hat keinen Zugriff auf das Mikrofon. Erlaube ihn unter Systemeinstellungen > Datenschutz & Sicherheit > Mikrofon und teste dann erneut.",
  microphoneDeviceFailed:
    "Voice konnte dieses Mikrofon nicht öffnen. Wähle ein anderes Mikrofon oder prüfe, ob es angeschlossen ist.",
  microphoneBusy: "Beende das Diktat und teste dann erneut.",
  microphoneTestFailed:
    "Der Mikrofontest ist fehlgeschlagen. Teste erneut oder wähle ein anderes Mikrofon.",
  microphoneStartFailed: "Voice konnte das Mikrofon nicht starten. Teste erneut.",
  microphoneTestReconnected:
    "Der Mikrofontest wurde gestoppt, während Voice die Verbindung wiederhergestellt hat. Teste erneut.",
  settingsAssignmentsSaveFailed: "Diese App-Zuordnungen konnten nicht gespeichert werden.",
  settingsSaveRejected: "Diese Einstellungen konnten nicht gespeichert werden.",
  settingsInstalledAppsFailed: "Der Hilfsprozess hat die installierten Apps nicht aufgelistet.",
  notepadWindowTitle: "Meeting-Notizen",
} as const satisfies Messages<typeof source>;
