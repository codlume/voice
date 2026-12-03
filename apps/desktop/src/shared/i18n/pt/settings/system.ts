import type { Messages } from "../../catalog.ts";
import type { system as source } from "../../settings/system.ts";

export const system = {
  "system.startup": "Inicialização",
  "system.openAtLogin": "Abrir ao iniciar sessão",
  "system.openAtLoginDetail":
    "Abre o Voice quando você inicia sessão no Mac, para o ditado ficar pronto na hora.",
  "system.openAtLoginNeedsApproval":
    "O macOS precisa da sua aprovação. Ative esta opção para abrir Itens de Início nos Ajustes do Sistema e permita o Voice.",
  "system.openAtLoginUnavailable": "Versões de desenvolvimento não podem abrir ao iniciar sessão.",
  "system.openAtLoginFailed": "Não foi possível alterar a abertura ao iniciar sessão.",
  "system.audio": "Áudio",
  "system.lowerAudio": "Baixar o áudio durante o ditado",
  "system.lowerAudioDetail":
    "Abaixa o volume das saídas compatíveis durante a gravação e depois o restaura.",
  "system.reduceVolumeBy": "Reduzir o volume em",
  "system.reduceVolumeByDetail": "100% silencia. Saídas sem controle de volume são silenciadas.",
  "system.percentReadout": "{percent}%",
  "system.percentValueText": "{percent} por cento",
  "system.appearance": "Aparência",
  "system.theme": "Tema",
  "system.themeDetail": "Acompanhe o seu Mac ou escolha claro ou escuro.",
  "system.themeSystem": "Sistema",
  "system.themeLight": "Claro",
  "system.themeDark": "Escuro",
  "system.showInDock": "Mostrar no Dock",
  "system.showInDockDetail":
    "Desativado, o Voice fica fora do Dock e do Cmd-Tab. Abra-o pela barra de menus.",
  "system.alwaysShowPill": "Mostrar a Flow Bar o tempo todo",
  "system.alwaysShowPillDetail": "Desativado, a Flow Bar só aparece enquanto você dita.",
  "system.motion": "Movimento",
  "system.pageAnimations": "Animações de página",
  "system.pageAnimationsDetail": "Defina a velocidade das páginas e da barra lateral.",
  "system.millisecondsReadout": "{ms} ms",
  "system.pageAnimationDuration": "Duração da animação de página",
  "system.millisecondsValueText": {
    one: "{ms} milissegundo",
    many: "{ms} de milissegundos",
    other: "{ms} milissegundos",
  },
  "system.reducedMotionHint":
    "“Reduzir movimento” está ativado nos ajustes do sistema, então as páginas mudam sem animação.",
  "system.replayPageAnimationPreview": "Repetir a prévia da animação de página",
} as const satisfies Messages<typeof source>;
