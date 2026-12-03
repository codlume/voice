import type { Messages } from "../../catalog.ts";
import type { models as source } from "../../settings/models.ts";

export const models = {
  "models.asrPurpose": "Reconocimiento de voz",
  "models.cleanupPurpose": "Limpieza de texto",
  "models.transformPurpose": "Transformaciones",
  "models.asrKind": "Modelo de voz",
  "models.cleanupKind": "Modelo de limpieza",
  "models.transformKind": "Modelo de transformación",
  "models.notInstalled": "No instalado",
  "models.downloading": "Descargando",
  "models.downloadingPercent": "Descargando {percent} %",
  "models.loading": "Cargando",
  "models.preparing": "Preparando para este Mac, unos 30 s",
  "models.installed": "Instalado",
  "models.installedLoadsOnTransform": "Instalado. Se carga al ejecutar una transformación.",
  "models.installedLoadsOnEnglish":
    "Instalado. Se carga cuando el idioma de dictado es inglés o Automático.",
  "models.installedLoadsWithCleanup":
    "Instalado. Se carga cuando la limpieza de texto está activada.",
  "models.install": "Instalar",
  "models.retry": "Reintentar",
  "models.uninstall": "Desinstalar",
  "models.cancel": "Cancelar",
  "models.installModel": "Instalar {name}",
  "models.retryModel": "Reintentar {name}",
  "models.uninstallModel": "Desinstalar {name}",
  "models.cancelModel": "Cancelar {name}",
  "models.installFailed": "No se pudo instalar {name}.",
  "models.retryFailed": "No se pudo reintentar {name}.",
  "models.uninstallFailed": "No se pudo desinstalar {name}.",
  "models.cancelFailed": "No se pudo cancelar {name}.",
  "models.asrUninstallTitle": "¿Desinstalar el modelo de voz?",
  "models.cleanupUninstallTitle": "¿Desinstalar el modelo de limpieza?",
  "models.transformUninstallTitle": "¿Desinstalar el modelo de transformación?",
  "models.asrUninstallDescription":
    "El dictado dejará de funcionar hasta que lo vuelvas a instalar, una descarga de unos {size}.",
  "models.cleanupUninstallDescription":
    "La limpieza de texto en inglés se detendrá hasta que lo vuelvas a instalar, una descarga de unos {size}.",
  "models.transformUninstallDescription":
    "Las transformaciones dejarán de funcionar hasta que lo vuelvas a instalar, una descarga de unos {size}.",
} as const satisfies Messages<typeof source>;
