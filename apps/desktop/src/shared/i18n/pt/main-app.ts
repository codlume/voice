import type { Messages } from "../catalog.ts";
import type { mainApp as source } from "../en/main-app.ts";

export const mainApp = {
  menuView: "Visualizar",
  menuActualSize: "Tamanho Real",
  menuZoomIn: "Ampliar",
  menuZoomOut: "Reduzir",
  trayAllowAccessibility: "Atalho desativado: permitir Acessibilidade…",
  trayAllowMicrophone: "Microfone desativado: permitir acesso…",
  traySignIn: "Entrar no Voice…",
  trayOpenVoice: "Abrir Voice",
  trayCopyLastTranscript: "Copiar a última transcrição",
  trayDownloadUpdate: "Baixar atualização…",
  trayRestartToUpdate: "Reiniciar para atualizar…",
  trayCheckForUpdates: "Buscar atualizações…",
  trayQuit: "Encerrar",
  updateFailedTitle: "Atualização do Voice",
  updateFailedReopening:
    "Não foi possível instalar a atualização. O Voice vai reabrir a versão atual para você continuar ditando e tentar novamente.",
  updateStillStopping:
    "O Voice ainda está sendo encerrado. Encerre e reabra o Voice antes de atualizar.",
  updateStopFailed:
    "O Voice não conseguiu parar com segurança. Encerre e reabra o Voice antes de atualizar.",
  appRestarting: "O Voice está reiniciando.",
  appClosing: "O Voice está fechando.",
  microphonesReconnecting: "Os microfones ficam indisponíveis enquanto o Voice se reconecta.",
  microphonesListFailed:
    "Não foi possível listar os microfones. Abra o Voice de novo para tentar novamente.",
  settingSaveFailed: "Não foi possível salvar este ajuste. Tente novamente.",
  modelUninstallLoadingAsr: "Aguarde o modelo de fala terminar de carregar.",
  modelUninstallLoadingCleanup: "Aguarde o modelo de limpeza terminar de carregar.",
  modelUninstallLoadingTransform: "Aguarde o modelo de transformação terminar de carregar.",
  modelUninstallWhileDictating: "Termine de ditar e depois desinstale o modelo de fala.",
  modelUninstallWhileTransforming:
    "Termine a transformação e depois desinstale o modelo de transformação.",
  updatesDisabledDevelopment: "As atualizações ficam desativadas em versões de desenvolvimento.",
  updatesUnavailable: "As atualizações não estão disponíveis nesta versão.",
  asrLoadFailed: "Falha ao carregar o modelo de fala",
  cleanupLoadFailed: "Falha ao carregar o modelo de limpeza",
  sessionAsrMissing: "Configure o modelo de fala no Voice primeiro",
  sessionAsrDownloading: "O modelo de fala ainda está sendo baixado",
  sessionHelperStopped: "O auxiliar do Voice parou",
  sessionHelperTimeout: "O auxiliar do Voice não respondeu",
  sessionTranscribeGaveUp: "A transcrição não terminou",
  sessionMicrophoneFailed: "Não foi possível usar o microfone",
  sessionCaptureFailed: "Não foi possível iniciar o ditado",
} as const satisfies Messages<typeof source>;
