import type { Messages } from "../catalog.ts";
import type { updates as source } from "../en/updates.ts";

export const updates = {
  updatesIdle: "As atualizações são verificadas automaticamente",
  updatesChecking: "Buscando atualizações…",
  updatesCurrent: "O Voice está atualizado",
  updatesAvailable: "A versão {version} está disponível",
  updatesDownloading: "Baixando {version} · {percent}%",
  updatesReady: "A versão {version} está pronta para instalar",
  updatesInstalling: "Instalando {version}…",
  updatesDownload: "Baixar {version}",
  updatesRestartToInstall: "Reiniciar para instalar {version}",
  updatesCheck: "Buscar atualizações",
  updatesFinishDictation: "Termine o ditado antes de reiniciar",
  updatesRestart: "Reiniciar",
  updatesCopyAndRestart: "Copiar transcrição e reiniciar",
  updatesRestartTitle: "Reiniciar o Voice para instalar a atualização?",
  updatesRestartDescription: "O Voice vai fechar e reabrir com a versão baixada.",
  updatesRestartHistorySaved:
    "O Voice vai fechar e reabrir com a versão baixada. Seu histórico está salvo neste Mac, então suas transcrições continuarão lá.",
  updatesRestartHistoryInMemory:
    "Seu histórico só é mantido até o Voice fechar. Copie sua última transcrição para a área de transferência antes de reiniciar. Isso substitui o conteúdo atual da área de transferência.",
  updatesRestartHistoryUnsaved:
    "Não foi possível salvar seu histórico neste Mac. Copie sua última transcrição para a área de transferência antes de reiniciar. Isso substitui o conteúdo atual da área de transferência.",
  updatesActionFailed: "A ação de atualização falhou. Tente novamente.",
  updatesFailed: "Falha na atualização",
  updatesWhatsChanged: "O que mudou",
  updatesEarlierReleases: "E versões anteriores",
  updatesViewOnGitHub: "Ver versão no GitHub",
} as const satisfies Messages<typeof source>;
