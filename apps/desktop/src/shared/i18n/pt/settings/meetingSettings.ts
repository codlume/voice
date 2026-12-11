import type { Messages } from "../../catalog.ts";
import type { meetingSettings as source } from "../../settings/meetingSettings.ts";

export const meetingSettings = {
  "meetingSettings.title": "Ajustes de reuniões",
  "meetingSettings.close": "Fechar ajustes de reuniões",
  "meetingSettings.saveFailed": "Não foi possível salvar os ajustes de reuniões.",
  "meetingSettings.maxLengthTitle": "Duração máxima",
  "meetingSettings.maxLengthDetail":
    "A gravação para ao atingir essa duração. Você recebe um aviso 5 minutos antes.",
  "meetingSettings.silencePromptTitle": "Perguntar após 10 minutos de silêncio",
  "meetingSettings.silencePromptDetail":
    "Verifica se a reunião terminou quando ninguém fala há 10 minutos.",
  "meetingSettings.openSummaryTitle": "Abrir resumo quando estiver pronto",
  "meetingSettings.openSummaryDetail": "Mostra a reunião aqui assim que o resumo for escrito.",
  "meetingSettings.retentionTitle": "Manter reuniões",
  "meetingSettings.autoFoldersTitle": "Pastas automáticas",
  "meetingSettings.autoFoldersDetail":
    "Adiciona a reunião a cada pasta automática cuja palavra aparece no título dela.",
  "meetingSettings.recognizeVoicesTitle": "Reconhecer vozes",
  "meetingSettings.recognizeVoicesDetail":
    "Lembra as vozes das pessoas que você nomeia, para que reuniões seguintes possam nomeá-las. As impressões de voz ficam neste Mac e são esquecidas ao desativar esta opção.",
  "meetingSettings.shortenTitle": "Manter reuniões por {period}?",
  "meetingSettings.shortenDescription": {
    one: "{count} reunião mais antiga será excluída com a transcrição, os resumos e suas ideias. Esta ação não pode ser desfeita.",
    many: "{count} de reuniões mais antigas serão excluídas com as transcrições, os resumos e suas ideias. Esta ação não pode ser desfeita.",
    other:
      "{count} reuniões mais antigas serão excluídas com as transcrições, os resumos e suas ideias. Esta ação não pode ser desfeita.",
  },
  "meetingSettings.shortenConfirm": "Excluir antigas",
} as const satisfies Messages<typeof source>;
