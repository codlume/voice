import type { Messages } from "../catalog.ts";
import type { mainMeetings as source } from "../en/main-meetings.ts";

export const mainMeetings = {
  meetingGone: "Deze vergadering staat niet meer op deze Mac.",
  meetingNotRecording: "De vergadering wordt niet opgenomen.",
  meetingCannotResume: "Deze vergadering kan nu niet worden hervat.",
  meetingNoLongerKeepable: "Deze vergadering vraagt niet meer om te worden bewaard.",
  meetingNoLongerDiscardable: "Deze vergadering kan niet meer worden weggegooid.",
  meetingSummaryNotNow: "Er kan nu geen samenvatting worden geschreven.",
  meetingNoAudioToRetranscribe: "Er is geen bewaarde audio om opnieuw te transcriberen.",
  meetingNoAudioToDelete: "Er is geen bewaarde audio om te verwijderen.",
  meetingAudioDeleteFailed: "De audio kan niet worden verwijderd. Probeer het opnieuw.",
  meetingStartFailed: "De opname kan niet starten. Controleer je microfoon en probeer het opnieuw.",
  meetingReconnecting: "Voice maakt opnieuw verbinding. Probeer het opnieuw.",
  meetingStopOtherFirst: "Stop eerst de andere vergadering.",
  meetingOldAudioClearFailed:
    "Voice kan de oude audio van deze vergadering niet wissen. Probeer het opnieuw.",
  meetingCannotNow: "Dit kan nu niet.",
  meetingAlreadyLive: "Er wordt al een vergadering opgenomen of gepauzeerd.",
  meetingDidNotStart: "De opname is niet gestart.",
  meetingStillStarting: "De vergadering wordt nog gestart.",
  meetingMicNotAllowed: "Voice mag de microfoon niet opnemen.",
  meetingSystemAudioNotAllowed: "Voice mag geen systeemaudio opnemen.",
  meetingMicStopped: "De microfoon is gestopt.",
  meetingSystemAudioStopped: "Systeemaudio is gestopt.",
  meetingDidNotStartRetry: "De opname is niet gestart. Probeer het opnieuw.",
  meetingHelperStopped: "De audiohelper van Voice is gestopt. Probeer het opnieuw.",
  summaryTooShort: "De vergadering was te kort om samen te vatten.",
  summaryNoTranscript: "Er is geen transcriptie om samen te vatten.",
  summaryModelUnavailable: "Download het samenvattingsmodel en probeer het opnieuw.",
  summaryTimedOut: "De samenvatting duurde te lang.",
  summaryRejected: "Het samenvattingsmodel gaf geen bruikbare samenvatting.",
  summaryModelStopped: "Het samenvattingsmodel is gestopt.",
  transformSelectionFailed: "Kan de selectie niet lezen",
  transformTimedOut: "De transformatie duurde te lang. Tekst ongewijzigd",
  transformRejected: "De transformatie gaf geen bruikbaar resultaat. Tekst ongewijzigd",
  transformModelStopped: "Het transformatiemodel is gestopt. Tekst ongewijzigd",
  transformNoLast: "Er is geen laatste transformatie om te kopiëren.",
  transformFallbackName: "Transformatie",
  transformClosing: "Voice wordt gesloten.",
  transformModelNotInstalled: "Het transformatiemodel is niet geïnstalleerd.",
  cleanupEngineStopped: "Het opschoonmodel is onverwacht gestopt.",
  transformEngineStopped: "Het transformatiemodel is onverwacht gestopt.",
  noticeAudioStopped:
    "Er komt geen audio meer binnen, dus de vergadering is gepauzeerd. Hervat om door te gaan met opnemen.",
  noticeMicNotAllowed:
    "Voice mag de microfoon niet meer opnemen, dus de vergadering is gepauzeerd. Hervat om door te gaan met opnemen.",
  noticeSystemAudioNotAllowed:
    "Voice mag geen systeemaudio meer opnemen, dus de vergadering is gepauzeerd. Hervat om door te gaan met opnemen.",
  noticeMicStopped:
    "De microfoon is gestopt, dus de vergadering is gepauzeerd. Hervat om door te gaan met opnemen.",
  noticeSystemAudioStopped:
    "Systeemaudio is gestopt, dus de vergadering is gepauzeerd. Hervat om door te gaan met opnemen.",
  noticeSystemAudioDenied:
    "Voice mag geen systeemaudio opnemen, dus deze vergadering neemt alleen je microfoon op.",
  noticeSystemAudioFailed:
    "Systeemaudio kan niet worden opgenomen, dus deze vergadering neemt alleen je microfoon op.",
  noticeRestartBlocked:
    "Er loopt een vergadering, dus Voice is niet herstart. Stop de vergadering en herstart daarna om de update te installeren.",
  noticeMaxLengthReached: "De opname is gestopt bij de maximale duur.",
  noticeSilenceStopped: "De opname is gestopt na 10 minuten zonder spraak.",
  noticeAtMaxLength: "Deze vergadering heeft de maximale duur bereikt en kan niet verder opnemen.",
  noticeFinalPassNoSpeakerModels:
    "Sprekerherkenning is niet gedownload, dus de definitieve transcriptie kan niet worden gemaakt. Download het in Vergaderingen instellen en probeer het opnieuw. De live transcriptie en de audio blijven bewaard.",
  noticeFinalPassFailed:
    "De definitieve transcriptie kan niet worden gemaakt. De live transcriptie blijft bewaard, en de audio ook, tot je het opnieuw probeert of die verwijdert.",
  noticeAudioDeleteFailed:
    "Voice kan de audio van deze vergadering niet verwijderen. Kies Verwijder audio om het opnieuw te proberen. Voice probeert het ook elke keer dat het opent.",
  noticeSummaryFailed: "De samenvatting kan niet worden geschreven.",
  noticeSummaryReady: "Je samenvatting is klaar.",
} as const satisfies Messages<typeof source>;
