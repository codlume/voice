import type { Messages } from "../catalog.ts";
import type { updates as source } from "../en/updates.ts";

export const updates = {
  updatesIdle: "Er wordt automatisch naar updates gezocht",
  updatesChecking: "Zoeken naar updates…",
  updatesCurrent: "Voice is up-to-date",
  updatesAvailable: "Versie {version} is beschikbaar",
  updatesDownloading: "{version} downloaden · {percent}%",
  updatesReady: "Versie {version} is klaar om te installeren",
  updatesInstalling: "{version} installeren…",
  updatesDownload: "Download {version}",
  updatesRestartToInstall: "Herstart om {version} te installeren",
  updatesCheck: "Zoek naar updates",
  updatesFinishDictation: "Rond het dicteren af voordat je herstart",
  updatesRestart: "Herstart",
  updatesCopyAndRestart: "Kopieer transcriptie en herstart",
  updatesRestartTitle: "Voice herstarten om de update te installeren?",
  updatesRestartDescription: "Voice sluit en opent opnieuw met de gedownloade versie.",
  updatesRestartHistorySaved:
    "Voice sluit en opent opnieuw met de gedownloade versie. Je geschiedenis is bewaard op deze Mac, dus je transcripties blijven er.",
  updatesRestartHistoryInMemory:
    "Je geschiedenis wordt alleen bewaard tot Voice sluit. Kopieer je laatste transcriptie naar het klembord voordat je herstart. Dit vervangt wat er nu op het klembord staat.",
  updatesRestartHistoryUnsaved:
    "Je geschiedenis kan niet op deze Mac worden bewaard. Kopieer je laatste transcriptie naar het klembord voordat je herstart. Dit vervangt wat er nu op het klembord staat.",
  updatesActionFailed: "De updateactie is mislukt. Probeer het opnieuw.",
  updatesFailed: "Update mislukt",
  updatesWhatsChanged: "Wat is er nieuw",
  updatesEarlierReleases: "En eerdere releases",
  updatesViewOnGitHub: "Bekijk release op GitHub",
} as const satisfies Messages<typeof source>;
