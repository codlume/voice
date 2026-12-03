import type { Messages } from "../catalog.ts";
import type { mainMeetings as source } from "../en/main-meetings.ts";

export const mainMeetings = {
  meetingGone: "Esta reunião não está mais neste Mac.",
  meetingNotRecording: "A reunião não está sendo gravada.",
  meetingCannotResume: "Não é possível retomar esta reunião agora.",
  meetingNoLongerKeepable: "Esta reunião não pergunta mais se deve ser mantida.",
  meetingNoLongerDiscardable: "Esta reunião não pode mais ser descartada.",
  meetingSummaryNotNow: "Não é possível escrever um resumo agora.",
  meetingNoAudioToRetranscribe: "Não há áudio guardado para transcrever novamente.",
  meetingNoAudioToDelete: "Não há áudio guardado para excluir.",
  meetingAudioDeleteFailed: "Não foi possível excluir o áudio. Tente novamente.",
  meetingStartFailed:
    "Não foi possível iniciar a gravação. Verifique seu microfone e tente novamente.",
  meetingReconnecting: "O Voice está se reconectando. Tente novamente.",
  meetingStopOtherFirst: "Pare a outra reunião primeiro.",
  meetingOldAudioClearFailed:
    "O Voice não conseguiu limpar o áudio antigo desta reunião. Tente novamente.",
  meetingCannotNow: "Não é possível fazer isso agora.",
  meetingAlreadyLive: "Já há uma reunião sendo gravada ou pausada.",
  meetingDidNotStart: "A gravação não começou.",
  meetingStillStarting: "A reunião ainda está começando.",
  meetingMicNotAllowed: "O Voice não tem permissão para gravar o microfone.",
  meetingSystemAudioNotAllowed: "O Voice não tem permissão para gravar o áudio do sistema.",
  meetingMicStopped: "O microfone parou.",
  meetingSystemAudioStopped: "O áudio do sistema parou.",
  meetingDidNotStartRetry: "A gravação não começou. Tente novamente.",
  meetingHelperStopped: "O auxiliar de áudio do Voice parou. Tente novamente.",
  summaryTooShort: "A reunião foi curta demais para resumir.",
  summaryNoTranscript: "Não há transcrição para resumir.",
  summaryModelUnavailable: "Baixe o modelo de resumo e tente novamente.",
  summaryTimedOut: "O resumo demorou demais.",
  summaryRejected: "O modelo de resumo não gerou um resumo utilizável.",
  summaryModelStopped: "O modelo de resumo parou.",
  transformSelectionFailed: "Não foi possível ler a seleção",
  transformTimedOut: "A transformação demorou demais. Texto inalterado",
  transformRejected: "A transformação não gerou um resultado utilizável. Texto inalterado",
  transformModelStopped: "O modelo de transformação parou. Texto inalterado",
  transformNoLast: "Não há uma última transformação para copiar.",
  transformFallbackName: "Transformação",
  transformClosing: "O Voice está fechando.",
  transformModelNotInstalled: "O modelo de transformação não está instalado.",
  cleanupEngineStopped: "O modelo de limpeza parou inesperadamente.",
  transformEngineStopped: "O modelo de transformação parou inesperadamente.",
  noticeAudioStopped:
    "O áudio parou de chegar, então a reunião foi pausada. Retome para continuar gravando.",
  noticeMicNotAllowed:
    "O Voice não tem mais permissão para gravar o microfone, então a reunião foi pausada. Retome para continuar gravando.",
  noticeSystemAudioNotAllowed:
    "O Voice não tem mais permissão para gravar o áudio do sistema, então a reunião foi pausada. Retome para continuar gravando.",
  noticeMicStopped:
    "O microfone parou, então a reunião foi pausada. Retome para continuar gravando.",
  noticeSystemAudioStopped:
    "O áudio do sistema parou, então a reunião foi pausada. Retome para continuar gravando.",
  noticeSystemAudioDenied:
    "O Voice não tem permissão para gravar o áudio do sistema, então esta reunião grava só o seu microfone.",
  noticeSystemAudioFailed:
    "Não foi possível gravar o áudio do sistema, então esta reunião grava só o seu microfone.",
  noticeRestartBlocked:
    "Há uma reunião em andamento, então o Voice não reiniciou. Pare a reunião e reinicie para instalar a atualização.",
  noticeMaxLengthReached: "A gravação parou ao atingir a duração máxima.",
  noticeSilenceStopped: "A gravação parou após 10 minutos sem fala.",
  noticeAtMaxLength: "Esta reunião atingiu a duração máxima e não pode gravar mais.",
  noticeFinalPassNoSpeakerModels:
    "A identificação de falantes não foi baixada, então não foi possível gerar a transcrição final. Baixe-a em Configurar Reuniões e tente novamente. A transcrição ao vivo e o áudio foram mantidos.",
  noticeFinalPassFailed:
    "Não foi possível gerar a transcrição final. A transcrição ao vivo foi mantida, assim como o áudio, até você tentar novamente ou excluí-lo.",
  noticeAudioDeleteFailed:
    "O Voice não conseguiu excluir o áudio desta reunião. Use Excluir áudio para tentar novamente. O Voice também tenta de novo sempre que é aberto.",
  noticeSummaryFailed: "Não foi possível escrever o resumo.",
  noticeSummaryReady: "Seu resumo está pronto.",
} as const satisfies Messages<typeof source>;
