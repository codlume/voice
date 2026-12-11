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
  "meetingSettings.speakerNamesTitle": "Nomes de quem fala",
  "meetingSettings.nameFromCalendarTitle": "Nomear quem fala pelo meu calendário",
  "meetingSettings.nameFromCalendarDetail":
    "Ao parar uma reunião, o Voice lê a lista de convidados do evento do calendário em que você estava e a usa para nomear quem fala. Ao desativar esta opção, o Voice deixa de ler seu calendário.",
  "meetingSettings.calendarNeedsAccess":
    "O Voice precisa de acesso aos seus calendários para ler a lista de convidados.",
  "meetingSettings.calendarAllow": "Permitir acesso",
  "meetingSettings.calendarGranted": "O Voice lê os convidados do evento que você grava.",
  "meetingSettings.calendarDenied":
    "O acesso ao calendário está desativado para o Voice. Ative em Ajustes do Sistema.",
  "meetingSettings.calendarOpenSettings": "Abrir Ajustes do Sistema",
  "meetingSettings.calendarUnavailable":
    "Sua organização ou o Tempo de Uso gerencia o acesso ao calendário neste Mac.",
  "meetingSettings.calendarAccessFailed": "Não foi possível pedir acesso ao calendário.",
  "meetingSettings.peopleDetail":
    "Renomeie as pessoas que o Voice conhece, ou esqueça a voz delas ou apague-as.",
  "meetingSettings.peopleManage": "Gerir pessoas",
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
