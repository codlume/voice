import type { Messages } from "../../catalog.ts";
import type { models as source } from "../../settings/models.ts";

export const models = {
  "models.asrPurpose": "Rozpoznawanie mowy",
  "models.cleanupPurpose": "Korekta tekstu",
  "models.transformPurpose": "Przekształcenia",
  "models.asrKind": "Model mowy",
  "models.cleanupKind": "Model korekty",
  "models.transformKind": "Model przekształceń",
  "models.notInstalled": "Niezainstalowany",
  "models.downloading": "Pobieranie",
  "models.downloadingPercent": "Pobieranie: {percent}%",
  "models.loading": "Wczytywanie",
  "models.preparing": "Przygotowywanie dla tego Maca, ok. 30 s",
  "models.installed": "Zainstalowany",
  "models.installedLoadsOnTransform":
    "Zainstalowany. Wczytuje się po uruchomieniu przekształcenia.",
  "models.installedLoadsOnEnglish":
    "Zainstalowany. Wczytuje się, gdy język dyktowania to Angielski lub Wykryj automatycznie.",
  "models.installedLoadsWithCleanup":
    "Zainstalowany. Wczytuje się, gdy korekta tekstu jest włączona.",
  "models.install": "Zainstaluj",
  "models.retry": "Ponów",
  "models.uninstall": "Odinstaluj",
  "models.cancel": "Anuluj",
  "models.installModel": "Zainstaluj: {name}",
  "models.retryModel": "Ponów: {name}",
  "models.uninstallModel": "Odinstaluj: {name}",
  "models.cancelModel": "Anuluj: {name}",
  "models.installFailed": "Nie udało się zainstalować: {name}.",
  "models.retryFailed": "Nie udało się ponowić: {name}.",
  "models.uninstallFailed": "Nie udało się odinstalować: {name}.",
  "models.cancelFailed": "Nie udało się anulować: {name}.",
  "models.asrUninstallTitle": "Odinstalować model mowy?",
  "models.cleanupUninstallTitle": "Odinstalować model korekty?",
  "models.transformUninstallTitle": "Odinstalować model przekształceń?",
  "models.asrUninstallDescription":
    "Dyktowanie nie będzie działać, dopóki nie zainstalujesz go ponownie. Do pobrania będzie ok. {size}.",
  "models.cleanupUninstallDescription":
    "Korekta tekstu po angielsku nie będzie działać, dopóki nie zainstalujesz go ponownie. Do pobrania będzie ok. {size}.",
  "models.transformUninstallDescription":
    "Przekształcenia nie będą działać, dopóki nie zainstalujesz go ponownie. Do pobrania będzie ok. {size}.",
} as const satisfies Messages<typeof source>;
