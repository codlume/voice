import type { Messages } from "../catalog.ts";
import type { help as source } from "../en/help.ts";

export const help = {
  helpClose: "Chiudi l'aiuto",
  helpShowMe: "Mostrami",
  helpShowMeLabel: "Mostrami {title}",
  helpAllTips: "Tutti i suggerimenti",
  helpStepCount: "{index} di {total}",
  helpStepStatus: "{title}, {index} di {total}. {body}",
  helpTryIt: "Prova",
  helpBack: "Indietro",
  helpDone: "Fine",
  helpNext: "Avanti",
  helpMeetingsHeading: "Come funziona Riunioni",
  helpMeetingsOverview:
    "Voice trascrive ciò che dici tu e gli altri in una riunione, su questo Mac, e lo riassume quando ti fermi.",
  helpMeetingsStartTitle: "Avvia una riunione",
  helpMeetingsStartBody:
    "Registra il tuo microfono e l'audio degli altri partecipanti. Fermala da qui, dalla barra dei menu o con l'abbreviazione per le riunioni.",
  helpMeetingsSettingsTitle: "Impostazioni riunioni",
  helpMeetingsSettingsBody:
    "Imposta la durata massima, per quanto tempo conservare le riunioni, le cartelle automatiche e quando si apre il riassunto.",
  helpMeetingsTabsTitle: "Note passate e Cartelle",
  helpMeetingsTabsBody:
    "Note passate elenca tutte le riunioni per giorno. Cartelle mostra le riunioni che hai raggruppato.",
  helpMeetingsSearchTitle: "Cerca",
  helpMeetingsSearchBody:
    "Trova una riunione per titolo, riassunto, le tue note o qualsiasi cosa sia stata detta.",
  helpMeetingsListTitle: "Le tue riunioni",
  helpMeetingsListBody:
    "Fai clic su una riunione per leggerne trascrizione e riassunto. Aggiungi a cartella la archivia.",
  helpMeetingsOverviewTitle: "Panoramica",
  helpMeetingsOverviewBody:
    "Il riassunto della riunione su cui ti trovi. Le riunioni brevi lo ricevono solo se lo chiedi.",
  helpInsightsHeading: "Come funziona Statistiche",
  helpInsightsOverview:
    "Calcolate su questo Mac dalle tue dettature. Voice conserva i numeri e le app, mai le tue parole.",
  helpInsightsPaceTitle: "Ritmo",
  helpInsightsPaceBody: "Quanto velocemente parli in parole al minuto, rispetto alla digitazione.",
  helpInsightsWordsTitle: "Parole",
  helpInsightsWordsBody: "Tutte le parole che hai dettato con Voice.",
  helpInsightsFixesTitle: "Correzioni di Voice",
  helpInsightsFixesBody: "Parole corrette per te dalla pulizia del testo e dal tuo dizionario.",
  helpInsightsStreakTitle: "Serie",
  helpInsightsStreakBody:
    "Giorni consecutivi in cui hai dettato. Ogni quadrato è un giorno; più scuro significa più parole.",
  helpInsightsWhereTitle: "Dove detti",
  helpInsightsWhereBody:
    "Quali tipi di app ricevono le tue parole. Cambia la categoria di un'app in Stile.",
} as const satisfies Messages<typeof source>;
