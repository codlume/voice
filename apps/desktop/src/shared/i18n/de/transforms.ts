import type { Messages } from "../catalog.ts";
import type { transforms as source } from "../en/transforms.ts";

export const transforms = {
  transformsTitle: "Umformungen",
  transformsSubtitle:
    "Wähle in einer beliebigen App Text aus, drücke einen Kurzbefehl, und Voice schreibt ihn direkt um.",
  transformsSwitch: "Umformungen",
  transformsOpenModels: "Modelle öffnen",
  transformsTurnFailed: "Umformungen konnten nicht geändert werden. Versuche es erneut.",
  transformsModelOff: "Schreibe ausgewählten Text in jeder App per Kurzbefehl um.",
  transformsModelMissing: "Das Umformungsmodell ist nicht installiert.",
  transformsModelDownloading: "Das Umformungsmodell wird heruntergeladen.",
  transformsModelDownloadingPercent: "Das Umformungsmodell wird heruntergeladen, {percent} %.",
  transformsModelFailed: "Das Umformungsmodell konnte nicht eingerichtet werden.",
  transformsModelReady: "Wähle in einer beliebigen App Text aus und drücke einen Kurzbefehl.",
  transformsDownloadTitle: "Umformungsmodell ({size}) herunterladen?",
  transformsDownloadDescription:
    "Umformungen laufen mit einem {size} großen Modell auf diesem Mac. Voice lädt es einmalig herunter, wenn du Umformungen einschaltest.",
  transformsDownloadAndTurnOn: "Laden und einschalten",
  transformsAfterDictation: "Nach dem Diktat",
  transformsAfterDictationDetail:
    "Läuft bei jedem Diktat anstelle der Bereinigung und kann das Gesagte kürzen. Deine ursprünglichen Worte bleiben im Verlauf, wenn der Verlauf aktiviert ist, und unter „Letzte Umformung“, bis Voice beendet wird.",
  transformsAutoApplyNone: "Keine",
  transformsAutoApplyFailed: "Deine Auswahl konnte nicht gespeichert werden. Versuche es erneut.",
  transformsList: "Deine Umformungen",
  transformsRestoreDefaults: "Standards wiederherstellen",
  transformsCreate: "Erstellen",
  transformsEmpty:
    "Keine Umformungen. Erstelle eine oder stelle „Polish“ und „Prompt Engineer“ wieder her.",
  transformsEditNamed: "„{name}“ bearbeiten",
  transformsPrivacy:
    "Umformungen laufen auf diesem Mac. Voice behält nichts außer der letzten Ausführung, und zwar nur im Arbeitsspeicher, bis Voice beendet wird. Unterstützt eine App keine Bedienungshilfen, kopiert Voice die Auswahl kurz über die Zwischenablage, was Zwischenablage-Manager aufzeichnen können. Formatierungen wie Fettdruck und Links bleiben nicht erhalten.",
  transformsCreateTitle: "Umformung erstellen",
  transformsCreateSave: "Umformung erstellen",
  transformsEditTitle: "Umformung bearbeiten",
  transformsEditSave: "Änderungen speichern",
  transformsSaveFailed: "Diese Umformung konnte nicht gespeichert werden. Versuche es erneut.",
  transformsName: "Name",
  transformsNamePlaceholder: "Aufzählung",
  transformsInstruction: "Anweisung",
  transformsInstructionPlaceholder: "Mach aus diesem Text eine kurze Aufzählung.",
  transformsEnterName: "Gib einen Namen ein.",
  transformsEnterInstruction: "Gib ein, was die Umformung tun soll.",
  transformsTooLong: "Verwende höchstens {max} Zeichen.",
  transformsShortcutModifier:
    "Halte die Control-, Option- oder Command-Taste zusammen mit einer weiteren Taste.",
  transformsShortcutTaken: "{name} verwendet diesen Kurzbefehl bereits.",
  transformsDeleteTransform: "Umformung löschen",
  transformsDeleteTitle: "Umformung löschen?",
  transformsDeleteDescription: "„{name}“ wird endgültig gelöscht.",
  transformsDelete: "Löschen",
  transformsDeleteFailed: "Diese Umformung konnte nicht gelöscht werden. Versuche es erneut.",
  transformsRestoreTitle: "Standardumformungen wiederherstellen?",
  transformsRestoreDescription:
    "Für {names} werden ursprünglicher Name, Anweisung und Kurzbefehl wiederhergestellt. Von dir erstellte Umformungen bleiben unverändert.",
  transformsRestoreWithheld:
    "{name} kommt ohne {shortcut} zurück, da {holder} diesen Kurzbefehl verwendet.",
  transformsRestore: "Wiederherstellen",
  transformsRestoreFailed:
    "Die Standards konnten nicht wiederhergestellt werden. Versuche es erneut.",
  transformsLast: "Letzte Umformung",
  transformsLastLoadFailed: "Die letzte Umformung konnte nicht geladen werden.",
  transformsLastEmpty:
    "Hier erscheint deine letzte Umformung, damit du das Original zurückkopieren kannst. Voice vergisst sie beim Beenden.",
  transformsBefore: "Vorher",
  transformsAfterNamed: "Nachher ({name})",
  transformsCopyOriginal: "Original kopieren",
  transformsCopyOriginalFailed: "Das Original konnte nicht kopiert werden. Versuche es erneut.",
  transformsCopyResult: "Ergebnis kopieren",
  transformsCopyResultFailed: "Das Ergebnis konnte nicht kopiert werden. Versuche es erneut.",
  transformsHintNone: "Du hast keine Umformungen.",
  transformsHintNoShortcut: "Keine deiner Umformungen hat einen Kurzbefehl.",
  transformsHintOff: "Umformungen sind aus, daher bewirken diese Kurzbefehle nichts.",
} as const satisfies Messages<typeof source>;
