import type { Messages } from "../../catalog.ts";
import type { general as source } from "../../settings/general.ts";

export const general = {
  "general.inputSection": "Ingresso",
  "general.microphoneTitle": "Microfono",
  "general.microphoneSystemDefault": "Predefinito",
  "general.microphoneUnavailable": "{name} (non disponibile)",
  "general.microphoneSaved": "{name} (salvato)",
  "general.microphoneDetail": "Le modifiche si applicano alla prossima dettatura.",
  "general.microphoneLoading": "Ricerca dei microfoni…",
  "general.microphoneMissing": "Ricollega questo microfono o scegline un altro prima di dettare.",
  "general.microphoneNone": "Nessun microfono trovato. Collega un microfono per dettare.",
  "general.microphoneCurrent":
    "Attualmente {name}. Le modifiche si applicano alla prossima dettatura.",
  "general.microphoneSaveFailed": "Impossibile salvare il microfono.",
  "general.microphoneTest": "Prova",
  "general.microphoneTestStop": "Ferma",
  "general.microphoneTestLabel": "Prova il microfono",
  "general.microphoneTestStopLabel": "Ferma la prova del microfono",
  "general.microphoneTestStarting": "Avvio del microfono…",
  "general.microphoneTestHeard": "Voice ti sente.",
  "general.microphoneTestQuiet":
    "Ancora nessun suono. Parla più forte o scegli un altro microfono.",
  "general.microphoneTestListening": "In ascolto. Di' qualcosa.",
  "general.microphoneTestNeedsAccess": "Voice ha bisogno dell'accesso al microfono per la prova.",
  "general.microphoneTestStopFailed": "Impossibile fermare la prova del microfono.",
  "general.microphoneAccessFailed": "Impossibile richiedere l'accesso al microfono.",
  "general.microphoneTestStartFailed": "Impossibile avviare la prova del microfono.",
  "general.dictationLanguageSection": "Lingua di dettatura",
  "general.dictationLanguageTitle": "Lingua parlata",
  "general.dictationLanguageDetail":
    "La tua scelta guida il riconoscimento vocale per la prossima dettatura. Scegli Automatico se parli più lingue. La pulizia del testo è più accurata in inglese.",
  "general.dictationLanguageAuto": "Automatico",
  "general.dictationLanguageSaveFailed": "Impossibile salvare la lingua di dettatura.",
  "general.afterDictationSection": "Dopo la dettatura",
  "general.clipboardTitle": "Copia la trascrizione negli appunti",
  "general.clipboardDetail":
    "Mette ogni trascrizione anche negli appunti, sostituendo ciò che avevi copiato prima.",
  "general.aboutSection": "Informazioni",
  "general.updateChannelTitle": "Canale di aggiornamento",
  "general.updateChannelDetail":
    "Stabile riceve le versioni regolari. Nightly riceve le build in anteprima.",
  "general.updateChannelStable": "Stabile",
  "general.updateChannelNightly": "Nightly",
  "general.updateChannelSaveFailed": "Impossibile cambiare il canale di aggiornamento.",
  "general.installedVersionTitle": "Versione installata",
  "general.updateStatusTitle": "Stato dell'aggiornamento",
} as const satisfies Messages<typeof source>;
