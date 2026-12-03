import type { Messages } from "../catalog.ts";
import type { help as source } from "../en/help.ts";

export const help = {
  helpClose: "Fechar ajuda",
  helpShowMe: "Mostrar",
  helpShowMeLabel: "Mostrar {title}",
  helpAllTips: "Todas as dicas",
  helpStepCount: "{index} de {total}",
  helpStepStatus: "{title}, {index} de {total}. {body}",
  helpTryIt: "Experimente",
  helpBack: "Voltar",
  helpDone: "Concluir",
  helpNext: "Próximo",
  helpMeetingsHeading: "Como funcionam as Reuniões",
  helpMeetingsOverview:
    "O Voice anota o que você e os outros dizem em uma reunião, neste Mac, e faz um resumo quando você para.",
  helpMeetingsStartTitle: "Iniciar uma reunião",
  helpMeetingsStartBody:
    "Grava o seu microfone e o áudio do outro lado. Pare aqui, pela barra de menus ou com o seu atalho de reunião.",
  helpMeetingsSettingsTitle: "Ajustes de reuniões",
  helpMeetingsSettingsBody:
    "Defina a duração máxima, por quanto tempo as reuniões são mantidas, as pastas automáticas e quando o resumo abre.",
  helpMeetingsTabsTitle: "Notas anteriores e Pastas",
  helpMeetingsTabsBody:
    "Notas anteriores lista todas as reuniões por dia. Pastas mostra as reuniões que você agrupou.",
  helpMeetingsSearchTitle: "Buscar",
  helpMeetingsSearchBody:
    "Encontra uma reunião pelo título, pelo resumo, pelas suas ideias ou por qualquer coisa dita nela.",
  helpMeetingsListTitle: "Suas reuniões",
  helpMeetingsListBody:
    "Clique em uma reunião para ler a transcrição e o resumo. Use “Adicionar à pasta” para arquivá-la.",
  helpMeetingsOverviewTitle: "Visão geral",
  helpMeetingsOverviewBody:
    "O resumo da reunião que você aponta. Reuniões curtas só ganham um quando você pede.",
  helpInsightsHeading: "Como funcionam as Estatísticas",
  helpInsightsOverview:
    "Contadas neste Mac a partir dos seus ditados. O Voice guarda os números e os apps, nunca as suas palavras.",
  helpInsightsPaceTitle: "Ritmo",
  helpInsightsPaceBody:
    "A velocidade com que você fala, em palavras por minuto, comparada à digitação.",
  helpInsightsWordsTitle: "Palavras",
  helpInsightsWordsBody: "Todas as palavras que você ditou com o Voice.",
  helpInsightsFixesTitle: "Correções do Voice",
  helpInsightsFixesBody: "Palavras que a limpeza e o seu dicionário corrigiram para você.",
  helpInsightsStreakTitle: "Sequência",
  helpInsightsStreakBody:
    "Dias seguidos em que você ditou. Cada quadrado é um dia; quanto mais escuro, mais palavras.",
  helpInsightsWhereTitle: "Onde você dita",
  helpInsightsWhereBody:
    "Quais tipos de app recebem suas palavras. Mude a categoria de um app em Estilo.",
} as const satisfies Messages<typeof source>;
