import type { Messages } from "../catalog.ts";
import type { mainMeetings as source } from "../en/main-meetings.ts";

export const mainMeetings = {
  meetingGone: "Dieses Meeting ist nicht mehr auf diesem Mac.",
  meetingNotRecording: "Das Meeting wird nicht aufgenommen.",
  meetingCannotResume: "Dieses Meeting kann jetzt nicht fortgesetzt werden.",
  meetingNoLongerKeepable: "Dieses Meeting fragt nicht mehr, ob es behalten werden soll.",
  meetingNoLongerDiscardable: "Dieses Meeting kann nicht mehr verworfen werden.",
  meetingSummaryNotNow: "Eine Zusammenfassung kann jetzt nicht erstellt werden.",
  meetingNoAudioToRetranscribe:
    "Es gibt kein aufbewahrtes Audio, das erneut transkribiert werden kann.",
  meetingNoAudioToDelete: "Es gibt kein aufbewahrtes Audio zum Löschen.",
  meetingAudioDeleteFailed: "Das Audio konnte nicht gelöscht werden. Versuche es erneut.",
  meetingStartFailed:
    "Die Aufnahme konnte nicht starten. Prüfe dein Mikrofon und versuche es erneut.",
  meetingReconnecting: "Voice stellt die Verbindung wieder her. Versuche es erneut.",
  meetingStopOtherFirst: "Beende zuerst das andere Meeting.",
  meetingOldAudioClearFailed:
    "Voice konnte das alte Audio dieses Meetings nicht entfernen. Versuche es erneut.",
  meetingCannotNow: "Das ist gerade nicht möglich.",
  meetingAlreadyLive: "Ein Meeting wird bereits aufgenommen oder ist pausiert.",
  meetingDidNotStart: "Die Aufnahme wurde nicht gestartet.",
  meetingStillStarting: "Das Meeting startet noch.",
  meetingMicNotAllowed: "Voice darf das Mikrofon nicht aufnehmen.",
  meetingSystemAudioNotAllowed: "Voice darf kein Systemaudio aufnehmen.",
  meetingMicStopped: "Das Mikrofon wurde unterbrochen.",
  meetingSystemAudioStopped: "Das Systemaudio wurde unterbrochen.",
  meetingDidNotStartRetry: "Die Aufnahme wurde nicht gestartet. Versuche es erneut.",
  meetingHelperStopped: "Der Audio-Hilfsprozess von Voice wurde beendet. Versuche es erneut.",
  summaryTooShort: "Das Meeting war zu kurz für eine Zusammenfassung.",
  summaryNoTranscript: "Es gibt kein Transkript zum Zusammenfassen.",
  summaryModelUnavailable: "Lade das Zusammenfassungsmodell und versuche es dann erneut.",
  summaryTimedOut: "Die Zusammenfassung hat zu lange gedauert.",
  summaryRejected: "Das Zusammenfassungsmodell hat keine brauchbare Zusammenfassung geliefert.",
  summaryModelStopped: "Das Zusammenfassungsmodell wurde beendet.",
  transformSelectionFailed: "Auswahl konnte nicht gelesen werden",
  transformTimedOut: "Die Umformung hat zu lange gedauert. Text unverändert",
  transformRejected: "Die Umformung hat kein brauchbares Ergebnis geliefert. Text unverändert",
  transformModelStopped: "Das Umformungsmodell wurde beendet. Text unverändert",
  transformNoLast: "Es gibt keine letzte Umformung zum Kopieren.",
  transformFallbackName: "Umformung",
  transformClosing: "Voice wird beendet.",
  transformModelNotInstalled: "Das Umformungsmodell ist nicht installiert.",
  cleanupEngineStopped: "Das Bereinigungsmodell wurde unerwartet beendet.",
  transformEngineStopped: "Das Umformungsmodell wurde unerwartet beendet.",
  noticeAudioStopped:
    "Es kommt kein Audio mehr an, daher ist das Meeting pausiert. Setze es fort, um weiter aufzunehmen.",
  noticeMicNotAllowed:
    "Voice darf das Mikrofon nicht mehr aufnehmen, daher ist das Meeting pausiert. Setze es fort, um weiter aufzunehmen.",
  noticeSystemAudioNotAllowed:
    "Voice darf kein Systemaudio mehr aufnehmen, daher ist das Meeting pausiert. Setze es fort, um weiter aufzunehmen.",
  noticeMicStopped:
    "Das Mikrofon wurde unterbrochen, daher ist das Meeting pausiert. Setze es fort, um weiter aufzunehmen.",
  noticeSystemAudioStopped:
    "Das Systemaudio wurde unterbrochen, daher ist das Meeting pausiert. Setze es fort, um weiter aufzunehmen.",
  noticeSystemAudioDenied:
    "Voice darf kein Systemaudio aufnehmen, daher nimmt dieses Meeting nur dein Mikrofon auf.",
  noticeSystemAudioFailed:
    "Systemaudio konnte nicht aufgenommen werden, daher nimmt dieses Meeting nur dein Mikrofon auf.",
  noticeRestartBlocked:
    "Ein Meeting läuft, daher wurde Voice nicht neu gestartet. Beende das Meeting und starte dann neu, um das Update zu installieren.",
  noticeMaxLengthReached: "Die Aufnahme wurde bei der maximalen Länge gestoppt.",
  noticeSilenceStopped: "Die Aufnahme wurde nach 10 Minuten ohne Sprache gestoppt.",
  noticeAtMaxLength:
    "Dieses Meeting hat seine maximale Länge erreicht und kann nicht weiter aufnehmen.",
  noticeFinalPassNoSpeakerModels:
    "Die Sprechererkennung ist nicht geladen, daher konnte das endgültige Transkript nicht erstellt werden. Lade sie unter „Meetings einrichten“ und versuche es erneut. Das Live-Transkript und das Audio bleiben erhalten.",
  noticeFinalPassFailed:
    "Das endgültige Transkript konnte nicht erstellt werden. Das Live-Transkript bleibt erhalten, ebenso das Audio, bis du es erneut versuchst oder es löschst.",
  noticeAudioDeleteFailed:
    "Voice konnte das Audio dieses Meetings nicht löschen. Wähle „Audio löschen“, um es erneut zu versuchen. Voice versucht es außerdem bei jedem Start erneut.",
  noticeSummaryFailed: "Die Zusammenfassung konnte nicht erstellt werden.",
  noticeSummaryReady: "Deine Zusammenfassung ist fertig.",
} as const satisfies Messages<typeof source>;
