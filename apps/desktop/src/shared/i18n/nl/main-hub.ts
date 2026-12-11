import type { Messages } from "../catalog.ts";
import type { mainHub as source } from "../en/main-hub.ts";

export const mainHub = {
  historyEntryGone: "Deze transcriptie staat niet meer in je geschiedenis.",
  historySavedDeleteFailed:
    "Kan deze transcriptie niet uit de bewaarde geschiedenis verwijderen. Probeer het opnieuw.",
  historyClearFailed: "Kan de bewaarde geschiedenis niet wissen. Probeer het opnieuw.",
  historyRetentionFailed:
    "Kan niet wijzigen waar je geschiedenis wordt bewaard. Probeer het opnieuw.",
  insightsClearFailed: "Kan inzichten niet wissen. Probeer het opnieuw.",
  meetingNotesSaveFailed: "Kan je gedachten niet bewaren. Probeer het opnieuw.",
  meetingRenameFailed: "Kan de naam van deze vergadering niet wijzigen. Probeer het opnieuw.",
  meetingSpeakerRenameFailed: "Kan de naam van deze spreker niet wijzigen. Probeer het opnieuw.",
  meetingDeleteFailed: "Kan deze vergadering niet verwijderen. Probeer het opnieuw.",
  meetingFoldersChangeFailed:
    "Kan de mappen van deze vergadering niet wijzigen. Probeer het opnieuw.",
  meetingSettingsSaveFailed: "Kan de vergaderinstellingen niet bewaren. Probeer het opnieuw.",
  meetingExportFailed: "Kan het bestand niet bewaren. Probeer een andere locatie.",
  personChangeFailed: "Kan deze persoon niet wijzigen. Probeer het opnieuw.",
  meetingToggleStart: "Start vergadering",
  meetingToggleStop: "Stop vergadering",
  meetingToggleWait: "Vergadering starten…",
  folderNameRequired: "Geef de map eerst een naam.",
  folderCreateFailed: "Kan deze map niet aanmaken. Probeer het opnieuw.",
  folderChangeFailed: "Kan deze map niet wijzigen. Probeer het opnieuw.",
  folderDeleteFailed: "Kan deze map niet verwijderen. Probeer het opnieuw.",
  accountUnavailable: "Accounts zijn niet beschikbaar in deze versie.",
  accountUnavailableDevelopment:
    "Stel VOICE_API_URL in om in te loggen vanuit een ontwikkelversie.",
  accountPasteCode: "Plak de hele code die in de browser staat.",
  accountSignInBrowserFailed: "Kan je browser niet openen om in te loggen.",
  accountSignInOffline: "Kan de Voice-server niet bereiken. Controleer je verbinding.",
  accountSignInRejected: "De Voice-server heeft deze inlog niet geaccepteerd.",
  accountStaleCode: "Die code is van een eerdere inlog. Plak de code die nu in de browser staat.",
  accountSessionEnded: "Je inlog is verlopen of ingetrokken.",
  accountDeleteFailed: "Kan je account niet verwijderen. Probeer het opnieuw.",
  accountDeleteOffline:
    "Kan Voice niet bereiken. Controleer je verbinding en probeer je account opnieuw te verwijderen.",
  accountDeleteReauth: "Log opnieuw in voordat je je account verwijdert.",
  accountDeleteCapturing: "Stop de opname voordat je je account verwijdert.",
  accountRevokeFailed:
    "Kan je vorige inlog niet beëindigen. Probeer het opnieuw voordat je je account verwijdert.",
  accountSignedInAsOther:
    "Je bent ingelogd als {email}, dus Voice heeft {otherEmail} niet verwijderd.",
  accountStillSignedInAs: "Voice is ingelogd als {email}, dus {otherEmail} is niet verwijderd.",
  accountNameShape: "De naam had niet de verwachte vorm.",
  accountFirstNameRequired: "Vul een voornaam in.",
  accountNameTooLong: "Een naam mag maximaal {max} tekens lang zijn.",
  accountNameSignedOut: "Log in om je naam te wijzigen.",
  accountNameDeleting: "Je naam kan niet worden gewijzigd terwijl je account wordt verwijderd.",
  accountNameSaving: "Je naam wordt nog bewaard.",
  accountNameSaveFailed: "Kan je naam niet bewaren. Probeer het opnieuw.",
  accountNameOffline:
    "Kan Voice niet bereiken. Controleer je verbinding en bewaar je naam opnieuw.",
  updateNewTranscript:
    "Er is een nieuwe transcriptie binnengekomen. Controleer die en herstart daarna.",
  updateTranscriptUnsaved:
    "Je laatste transcriptie is nergens bewaard. Kopieer die en herstart daarna.",
  updateCheckFailed:
    "Kan niet naar updates zoeken. Controleer je verbinding en probeer het opnieuw.",
  updateDownloadFailed:
    "De update kan niet worden gedownload. Controleer je verbinding en probeer het opnieuw.",
  updateInstallFailed:
    "De update kan niet worden geïnstalleerd. Stop Voice, open het opnieuw en probeer het nog eens.",
  updateRestartFailed:
    "Voice kan niet herstarten voor de update. Stop Voice, open het opnieuw en probeer het nog eens.",
  updateNotReady: "Er is geen update klaar om te installeren.",
  updateFinishDictation: "Rond het dicteren af voordat je Voice herstart.",
  updateRestarting: "Voice wordt herstart voor een update.",
  microphonePermissionDenied:
    "Voice heeft geen toegang tot de microfoon. Zet het aan in Systeeminstellingen > Privacy en beveiliging > Microfoon en test opnieuw.",
  microphoneDeviceFailed:
    "Voice kan deze microfoon niet openen. Kies een andere microfoon of controleer of deze is aangesloten.",
  microphoneBusy: "Rond het dicteren af en test daarna opnieuw.",
  microphoneTestFailed: "De microfoontest is mislukt. Test opnieuw of kies een andere microfoon.",
  microphoneStartFailed: "Voice kan de microfoon niet starten. Test opnieuw.",
  microphoneTestReconnected:
    "De microfoontest is gestopt terwijl Voice opnieuw verbinding maakte. Test opnieuw.",
  settingsAssignmentsSaveFailed: "Kan deze app-toewijzingen niet bewaren.",
  settingsSaveRejected: "Kan deze instellingen niet bewaren.",
  settingsInstalledAppsFailed: "De helper heeft geen geïnstalleerde apps doorgegeven.",
  notepadWindowTitle: "Vergaderkladblok",
} as const satisfies Messages<typeof source>;
