import type { Messages } from "../catalog.ts";
import type { updates as source } from "../en/updates.ts";

export const updates = {
  updatesIdle: "Gli aggiornamenti vengono verificati automaticamente",
  updatesChecking: "Verifica aggiornamenti…",
  updatesCurrent: "Voice è aggiornato",
  updatesAvailable: "È disponibile la versione {version}",
  updatesDownloading: "Download di {version} · {percent}%",
  updatesReady: "La versione {version} è pronta per l'installazione",
  updatesInstalling: "Installazione di {version}…",
  updatesDownload: "Scarica {version}",
  updatesRestartToInstall: "Riavvia per installare {version}",
  updatesCheck: "Verifica aggiornamenti",
  updatesFinishDictation: "Termina la dettatura prima di riavviare",
  updatesRestart: "Riavvia",
  updatesCopyAndRestart: "Copia trascrizione e riavvia",
  updatesRestartTitle: "Riavviare Voice per installare l'aggiornamento?",
  updatesRestartDescription: "Voice si chiuderà e si riaprirà con la versione scaricata.",
  updatesRestartHistorySaved:
    "Voice si chiuderà e si riaprirà con la versione scaricata. La cronologia è salvata su questo Mac, quindi le tue trascrizioni saranno ancora lì.",
  updatesRestartHistoryInMemory:
    "La cronologia viene conservata solo finché Voice non si chiude. Copia l'ultima trascrizione negli appunti prima di riavviare. Questo sostituisce il contenuto attuale degli appunti.",
  updatesRestartHistoryUnsaved:
    "Impossibile salvare la cronologia su questo Mac. Copia l'ultima trascrizione negli appunti prima di riavviare. Questo sostituisce il contenuto attuale degli appunti.",
  updatesActionFailed: "L'operazione di aggiornamento non è riuscita. Riprova.",
  updatesFailed: "Aggiornamento non riuscito",
  updatesWhatsChanged: "Novità",
  updatesEarlierReleases: "E versioni precedenti",
  updatesViewOnGitHub: "Vedi la versione su GitHub",
} as const satisfies Messages<typeof source>;
