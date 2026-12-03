import type { Messages } from "../../catalog.ts";
import type { models as source } from "../../settings/models.ts";

export const models = {
  "models.asrPurpose": "Spraakherkenning",
  "models.cleanupPurpose": "Tekst opschonen",
  "models.transformPurpose": "Transformaties",
  "models.asrKind": "Spraakmodel",
  "models.cleanupKind": "Opschoonmodel",
  "models.transformKind": "Transformatiemodel",
  "models.notInstalled": "Niet geïnstalleerd",
  "models.downloading": "Downloaden",
  "models.downloadingPercent": "Downloaden {percent}%",
  "models.loading": "Laden",
  "models.preparing": "Voorbereiden voor deze Mac, ca. 30 s",
  "models.installed": "Geïnstalleerd",
  "models.installedLoadsOnTransform":
    "Geïnstalleerd. Wordt geladen als je een transformatie uitvoert.",
  "models.installedLoadsOnEnglish":
    "Geïnstalleerd. Wordt geladen als de dicteertaal Engels of Automatisch is.",
  "models.installedLoadsWithCleanup": "Geïnstalleerd. Wordt geladen als tekst opschonen aan staat.",
  "models.install": "Installeer",
  "models.retry": "Probeer opnieuw",
  "models.uninstall": "Verwijder",
  "models.cancel": "Annuleer",
  "models.installModel": "Installeer {name}",
  "models.retryModel": "Probeer {name} opnieuw",
  "models.uninstallModel": "Verwijder {name}",
  "models.cancelModel": "Annuleer {name}",
  "models.installFailed": "Kan {name} niet installeren.",
  "models.retryFailed": "Kan {name} niet opnieuw proberen.",
  "models.uninstallFailed": "Kan {name} niet verwijderen.",
  "models.cancelFailed": "Kan {name} niet annuleren.",
  "models.asrUninstallTitle": "Spraakmodel verwijderen?",
  "models.cleanupUninstallTitle": "Opschoonmodel verwijderen?",
  "models.transformUninstallTitle": "Transformatiemodel verwijderen?",
  "models.asrUninstallDescription":
    "Dicteren werkt niet meer tot je het opnieuw installeert, een download van ongeveer {size}.",
  "models.cleanupUninstallDescription":
    "Het opschonen van Engelse tekst stopt tot je het opnieuw installeert, een download van ongeveer {size}.",
  "models.transformUninstallDescription":
    "Transformaties werken niet meer tot je het opnieuw installeert, een download van ongeveer {size}.",
} as const satisfies Messages<typeof source>;
