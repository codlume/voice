import type { Messages } from "../catalog.ts";
import type { mainHub as source } from "../en/main-hub.ts";

export const mainHub = {
  historyEntryGone: "Esta transcrição não está mais no seu histórico.",
  historySavedDeleteFailed:
    "Não foi possível excluir esta transcrição do histórico salvo. Tente novamente.",
  historyClearFailed: "Não foi possível limpar o histórico salvo. Tente novamente.",
  historyRetentionFailed:
    "Não foi possível mudar onde o seu histórico é guardado. Tente novamente.",
  insightsClearFailed: "Não foi possível limpar as estatísticas. Tente novamente.",
  meetingNotesSaveFailed: "Não foi possível salvar suas ideias. Tente novamente.",
  meetingRenameFailed: "Não foi possível renomear esta reunião. Tente novamente.",
  meetingSpeakerRenameFailed: "Não foi possível renomear este falante. Tente novamente.",
  meetingDeleteFailed: "Não foi possível excluir esta reunião. Tente novamente.",
  meetingFoldersChangeFailed: "Não foi possível alterar as pastas desta reunião. Tente novamente.",
  meetingSettingsSaveFailed: "Não foi possível salvar os ajustes de reuniões. Tente novamente.",
  meetingExportFailed: "Não foi possível salvar o arquivo. Tente outro local.",
  personChangeFailed: "Não foi possível alterar esta pessoa. Tente novamente.",
  meetingToggleStart: "Iniciar reunião",
  meetingToggleStop: "Parar reunião",
  meetingToggleWait: "Iniciando reunião…",
  folderNameRequired: "Dê um nome à pasta primeiro.",
  folderCreateFailed: "Não foi possível criar esta pasta. Tente novamente.",
  folderChangeFailed: "Não foi possível alterar esta pasta. Tente novamente.",
  folderDeleteFailed: "Não foi possível excluir esta pasta. Tente novamente.",
  accountUnavailable: "As contas não estão disponíveis nesta versão.",
  accountUnavailableDevelopment:
    "Defina VOICE_API_URL para entrar a partir de uma versão de desenvolvimento.",
  accountPasteCode: "Cole o código inteiro exibido no navegador.",
  accountSignInBrowserFailed: "Não foi possível abrir o navegador para entrar.",
  accountSignInOffline: "Não foi possível acessar o servidor do Voice. Verifique sua conexão.",
  accountSignInRejected: "O servidor do Voice não aceitou este login.",
  accountStaleCode: "Esse código é de um login anterior. Cole o código exibido agora no navegador.",
  accountSessionEnded: "Seu login expirou ou foi revogado.",
  accountDeleteFailed: "Não foi possível excluir sua conta. Tente novamente.",
  accountDeleteOffline:
    "Não foi possível acessar o Voice. Verifique sua conexão e tente excluir sua conta novamente.",
  accountDeleteReauth: "Entre novamente antes de excluir sua conta.",
  accountDeleteCapturing: "Pare a gravação antes de excluir sua conta.",
  accountRevokeFailed:
    "Não foi possível encerrar seu login anterior. Tente novamente antes de excluir sua conta.",
  accountSignedInAsOther: "Você entrou como {email}, então o Voice não excluiu {otherEmail}.",
  accountStillSignedInAs: "O Voice está conectado como {email}, então não excluiu {otherEmail}.",
  accountNameShape: "O nome não está no formato esperado.",
  accountFirstNameRequired: "Digite um nome.",
  accountNameTooLong: "Um nome pode ter no máximo {max} caracteres.",
  accountNameSignedOut: "Entre para alterar seu nome.",
  accountNameDeleting: "Não é possível alterar o nome durante a exclusão da conta.",
  accountNameSaving: "Seu nome ainda está sendo salvo.",
  accountNameSaveFailed: "Não foi possível salvar seu nome. Tente novamente.",
  accountNameOffline:
    "Não foi possível acessar o Voice. Verifique sua conexão e salve seu nome novamente.",
  updateNewTranscript: "Chegou uma nova transcrição. Confira e depois reinicie.",
  updateTranscriptUnsaved:
    "Sua última transcrição não está salva em nenhum lugar. Copie-a e depois reinicie.",
  updateCheckFailed:
    "Não foi possível buscar atualizações. Verifique sua conexão e tente novamente.",
  updateDownloadFailed:
    "Não foi possível baixar a atualização. Verifique sua conexão e tente novamente.",
  updateInstallFailed:
    "Não foi possível instalar a atualização. Encerre e reabra o Voice e tente novamente.",
  updateRestartFailed:
    "O Voice não conseguiu reiniciar para a atualização. Encerre e reabra o Voice e tente novamente.",
  updateNotReady: "Nenhuma atualização está pronta para instalar.",
  updateFinishDictation: "Termine o ditado antes de reiniciar o Voice.",
  updateRestarting: "O Voice está reiniciando para uma atualização.",
  microphonePermissionDenied:
    "O Voice não tem acesso ao microfone. Ative em Ajustes do Sistema > Privacidade e Segurança > Microfone e teste novamente.",
  microphoneDeviceFailed:
    "O Voice não conseguiu abrir este microfone. Escolha outro microfone ou verifique se ele está conectado.",
  microphoneBusy: "Termine de ditar e teste novamente.",
  microphoneTestFailed: "O teste do microfone falhou. Teste novamente ou escolha outro microfone.",
  microphoneStartFailed: "O Voice não conseguiu iniciar o microfone. Teste novamente.",
  microphoneTestReconnected:
    "O teste do microfone parou enquanto o Voice se reconectava. Teste novamente.",
  settingsAssignmentsSaveFailed: "Não foi possível salvar estas atribuições de apps.",
  settingsSaveRejected: "Não foi possível salvar estes ajustes.",
  settingsInstalledAppsFailed: "O auxiliar não listou os apps instalados.",
  notepadWindowTitle: "Bloco de notas da reunião",
} as const satisfies Messages<typeof source>;
