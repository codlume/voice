import type { Messages } from "../catalog.ts";
import type { help as source } from "../en/help.ts";

export const help = {
  helpClose: "Hilfe schließen",
  helpShowMe: "Zeigen",
  helpShowMeLabel: "{title} zeigen",
  helpAllTips: "Alle Tipps",
  helpStepCount: "{index} von {total}",
  helpStepStatus: "{title}, {index} von {total}. {body}",
  helpTryIt: "Ausprobieren",
  helpBack: "Zurück",
  helpDone: "Fertig",
  helpNext: "Weiter",
  helpMeetingsHeading: "So funktionieren Meetings",
  helpMeetingsOverview:
    "Voice schreibt auf diesem Mac mit, was du und die anderen in einem Meeting sagen, und fasst es zusammen, wenn du stoppst.",
  helpMeetingsStartTitle: "Meeting starten",
  helpMeetingsStartBody:
    "Nimmt dein Mikrofon und den Ton der Gegenseite auf. Stoppe es hier, über die Menüleiste oder mit deinem Meeting-Kurzbefehl.",
  helpMeetingsSettingsTitle: "Meeting-Einstellungen",
  helpMeetingsSettingsBody:
    "Lege die maximale Länge fest, wie lange Meetings aufbewahrt werden, automatische Ordner und wann sich die Zusammenfassung öffnet.",
  helpMeetingsTabsTitle: "Frühere Notizen und Ordner",
  helpMeetingsTabsBody:
    "„Frühere Notizen“ listet alle Meetings nach Tag. „Ordner“ zeigt die Meetings, die du zusammen abgelegt hast.",
  helpMeetingsSearchTitle: "Suche",
  helpMeetingsSearchBody:
    "Findet ein Meeting über Titel, Zusammenfassung, deine Gedanken oder alles, was darin gesagt wurde.",
  helpMeetingsListTitle: "Deine Meetings",
  helpMeetingsListBody:
    "Klicke auf ein Meeting, um Transkript und Zusammenfassung zu lesen. Mit „Zu Ordner hinzufügen“ legst du es ab.",
  helpMeetingsOverviewTitle: "Überblick",
  helpMeetingsOverviewBody:
    "Die Zusammenfassung des Meetings, auf das du zeigst. Kurze Meetings bekommen nur eine, wenn du darum bittest.",
  helpInsightsHeading: "So funktioniert die Statistik",
  helpInsightsOverview:
    "Auf diesem Mac aus deinen Diktaten gezählt. Voice speichert die Zahlen und die Apps, nie deine Worte.",
  helpInsightsPaceTitle: "Tempo",
  helpInsightsPaceBody:
    "Wie schnell du sprichst, in Wörtern pro Minute, verglichen mit dem Tippen.",
  helpInsightsWordsTitle: "Wörter",
  helpInsightsWordsBody: "Jedes Wort, das du mit Voice diktiert hast.",
  helpInsightsFixesTitle: "Korrekturen durch Voice",
  helpInsightsFixesBody:
    "Wörter, die die Bereinigung und dein Wörterbuch für dich korrigiert haben.",
  helpInsightsStreakTitle: "Serie",
  helpInsightsStreakBody:
    "Tage in Folge, an denen du diktiert hast. Jedes Quadrat ist ein Tag, je dunkler, desto mehr Wörter.",
  helpInsightsWhereTitle: "Wo du diktierst",
  helpInsightsWhereBody:
    "Welche Arten von Apps deine Wörter bekommen. Die Kategorie einer App änderst du unter „Stil“.",
} as const satisfies Messages<typeof source>;
