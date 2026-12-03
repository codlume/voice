import type { Messages } from "../../catalog.ts";
import type { privacy as source } from "../../settings/privacy.ts";

export const privacy = {
  "privacy.retentionMemory": "Até sair do Voice",
  "privacy.retentionDay": "24 horas",
  "privacy.retentionMonth": "30 dias",
  "privacy.retentionForever": "Para sempre",
  "privacy.olderLossTitle": "Manter o histórico por {period}?",
  "privacy.olderLossDescription": {
    one: "{count} transcrição mais antiga será excluída do seu histórico. Esta ação não pode ser desfeita.",
    many: "{count} de transcrições mais antigas serão excluídas do seu histórico. Esta ação não pode ser desfeita.",
    other:
      "{count} transcrições mais antigas serão excluídas do seu histórico. Esta ação não pode ser desfeita.",
  },
  "privacy.olderLossConfirm": "Excluir antigas",
  "privacy.savedLossTitle": "Manter o histórico só até você encerrar o Voice?",
  "privacy.savedLossDescription": {
    one: "{count} transcrição salva será excluída deste Mac agora. O Início continua a mostrá-la até você encerrar o Voice. Esta ação não pode ser desfeita.",
    many: "{count} de transcrições salvas serão excluídas deste Mac agora. O Início continua a mostrá-las até você encerrar o Voice. Esta ação não pode ser desfeita.",
    other:
      "{count} transcrições salvas serão excluídas deste Mac agora. O Início continua a mostrá-las até você encerrar o Voice. Esta ação não pode ser desfeita.",
  },
  "privacy.savedLossConfirm": "Excluir deste Mac",
  "privacy.diagnosticsSection": "Diagnóstico",
  "privacy.diagnosticsTitle": "Compartilhar relatórios de falhas",
  "privacy.diagnosticsDetail":
    "Envia falhas, tempos de ditado e eventos do app, como um reinício do auxiliar ou uma limpeza que falhou. Nunca envia suas palavras, seu áudio, sua área de transferência nem o app em que você dita. Ao ativar, a mudança vale na próxima vez que o Voice abrir. Ao desativar, o envio para na hora.",
  "privacy.meetingsSection": "Reuniões",
  "privacy.keepMeetingsTitle": "Manter reuniões",
  "privacy.readingMeetings": "Lendo suas reuniões…",
  "privacy.meetingSettingsButton": "Ajustes de reuniões…",
  "privacy.insightsSection": "Estatísticas",
  "privacy.clearInsightsTitle": "Limpar estatísticas",
  "privacy.clearInsightsDetail":
    "Exclui deste Mac suas contagens de palavras, ritmo, correções, sequências e uso de apps. Seu dicionário e seus trechos ficam.",
  "privacy.clearButton": "Limpar…",
  "privacy.clearInsightsConfirmTitle": "Limpar estatísticas?",
  "privacy.clearInsightsConfirmDescription":
    "Suas palavras, ritmo, correções, sequências e uso de apps voltam a zero. Esta ação não pode ser desfeita.",
  "privacy.clearConfirm": "Limpar",
  "privacy.clearInsightsFailed": "Não foi possível limpar as estatísticas.",
  "privacy.historySection": "Histórico",
  "privacy.keepHistoryTitle": "Manter histórico",
  "privacy.keepHistoryDetail":
    "Suas transcrições no Início. O histórico salvo fica neste Mac. O áudio nunca é salvo.",
  "privacy.changeRetentionFailed": "Não foi possível mudar onde o seu histórico é guardado.",
  "privacy.clearHistoryTitle": "Limpar histórico",
  "privacy.clearHistoryDetail":
    "Exclui todas as transcrições do seu histórico, da memória e deste Mac.",
  "privacy.clearHistoryConfirmTitle": "Limpar histórico?",
  "privacy.clearHistoryConfirmDescription":
    "Todas as transcrições do seu histórico serão excluídas. Esta ação não pode ser desfeita.",
  "privacy.clearHistoryFailed": "Não foi possível limpar o histórico.",
} as const satisfies Messages<typeof source>;
