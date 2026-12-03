import type { Messages } from "../../catalog.ts";
import type { models as source } from "../../settings/models.ts";

export const models = {
  "models.asrPurpose": "Reconhecimento de fala",
  "models.cleanupPurpose": "Limpeza de texto",
  "models.transformPurpose": "Transformações",
  "models.asrKind": "Modelo de fala",
  "models.cleanupKind": "Modelo de limpeza",
  "models.transformKind": "Modelo de transformação",
  "models.notInstalled": "Não instalado",
  "models.downloading": "Baixando",
  "models.downloadingPercent": "Baixando {percent}%",
  "models.loading": "Carregando",
  "models.preparing": "Preparando para este Mac, cerca de 30 s",
  "models.installed": "Instalado",
  "models.installedLoadsOnTransform": "Instalado. Carrega quando você executa uma transformação.",
  "models.installedLoadsOnEnglish":
    "Instalado. Carrega quando o idioma do ditado é inglês ou Automático.",
  "models.installedLoadsWithCleanup": "Instalado. Carrega quando a limpeza de texto está ativada.",
  "models.install": "Instalar",
  "models.retry": "Tentar de novo",
  "models.uninstall": "Desinstalar",
  "models.cancel": "Cancelar",
  "models.installModel": "Instalar {name}",
  "models.retryModel": "Tentar {name} de novo",
  "models.uninstallModel": "Desinstalar {name}",
  "models.cancelModel": "Cancelar {name}",
  "models.installFailed": "Não foi possível instalar {name}.",
  "models.retryFailed": "Não foi possível tentar {name} de novo.",
  "models.uninstallFailed": "Não foi possível desinstalar {name}.",
  "models.cancelFailed": "Não foi possível cancelar {name}.",
  "models.asrUninstallTitle": "Desinstalar o modelo de fala?",
  "models.cleanupUninstallTitle": "Desinstalar o modelo de limpeza?",
  "models.transformUninstallTitle": "Desinstalar o modelo de transformação?",
  "models.asrUninstallDescription":
    "O ditado para de funcionar até você instalá-lo de novo, um download de cerca de {size}.",
  "models.cleanupUninstallDescription":
    "A limpeza de texto em inglês para até você instalá-lo de novo, um download de cerca de {size}.",
  "models.transformUninstallDescription":
    "As transformações param de funcionar até você instalá-lo de novo, um download de cerca de {size}.",
} as const satisfies Messages<typeof source>;
