import type { Messages } from "../catalog.ts";
import type { help as source } from "../en/help.ts";

export const help = {
  helpClose: "Sluit help",
  helpShowMe: "Laat zien",
  helpShowMeLabel: "Laat {title} zien",
  helpAllTips: "Alle tips",
  helpStepCount: "{index} van {total}",
  helpStepStatus: "{title}, {index} van {total}. {body}",
  helpTryIt: "Probeer het",
  helpBack: "Vorige",
  helpDone: "Gereed",
  helpNext: "Volgende",
  helpMeetingsHeading: "Zo werkt Vergaderingen",
  helpMeetingsOverview:
    "Voice schrijft op wat jij en de anderen in een vergadering zeggen, op deze Mac, en vat het samen als je stopt.",
  helpMeetingsStartTitle: "Start een vergadering",
  helpMeetingsStartBody:
    "Neemt je microfoon en de audio van de andere kant op. Stop hier, via de menubalk of met je vergadersneltoets.",
  helpMeetingsSettingsTitle: "Vergaderinstellingen",
  helpMeetingsSettingsBody:
    "Stel de maximale duur in, hoelang vergaderingen worden bewaard, automatische mappen en wanneer de samenvatting opent.",
  helpMeetingsTabsTitle: "Eerdere notities en Mappen",
  helpMeetingsTabsBody:
    "Eerdere notities toont elke vergadering per dag. Mappen toont de vergaderingen die je samen hebt opgeborgen.",
  helpMeetingsSearchTitle: "Zoek",
  helpMeetingsSearchBody:
    "Vindt een vergadering op titel, samenvatting, je gedachten of alles wat erin is gezegd.",
  helpMeetingsListTitle: "Je vergaderingen",
  helpMeetingsListBody:
    "Klik op een vergadering om de transcriptie en samenvatting te lezen. Met Voeg toe aan map berg je hem op.",
  helpMeetingsOverviewTitle: "Overzicht",
  helpMeetingsOverviewBody:
    "De samenvatting van de vergadering die je aanwijst. Korte vergaderingen krijgen er alleen een als je erom vraagt.",
  helpInsightsHeading: "Zo werkt Inzichten",
  helpInsightsOverview:
    "Geteld op deze Mac op basis van je dictaten. Voice bewaart de cijfers en de apps, nooit je woorden.",
  helpInsightsPaceTitle: "Tempo",
  helpInsightsPaceBody: "Hoe snel je spreekt in woorden per minuut, vergeleken met typen.",
  helpInsightsWordsTitle: "Woorden",
  helpInsightsWordsBody: "Elk woord dat je met Voice hebt gedicteerd.",
  helpInsightsFixesTitle: "Correcties door Voice",
  helpInsightsFixesBody: "Woorden die opschonen en je woordenboek voor je hebben verbeterd.",
  helpInsightsStreakTitle: "Reeks",
  helpInsightsStreakBody:
    "Aantal dagen op rij dat je hebt gedicteerd. Elk vakje is een dag; donkerder betekent meer woorden.",
  helpInsightsWhereTitle: "Waar je dicteert",
  helpInsightsWhereBody:
    "Welke soorten apps je woorden krijgen. Wijzig de categorie van een app in Stijl.",
} as const satisfies Messages<typeof source>;
