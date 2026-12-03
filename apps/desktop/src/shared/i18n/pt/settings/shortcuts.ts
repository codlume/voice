import type { Messages } from "../../catalog.ts";
import type { shortcuts as source } from "../../settings/shortcuts.ts";

export const shortcuts = {
  "shortcuts.dictationSection": "Ditado",
  "shortcuts.holdToTalkTitle": "Segure para falar",
  "shortcuts.holdToTalkDetail": "Segure a tecla enquanto fala.",
  "shortcuts.toggleDictationTitle": "Alternar ditado",
  "shortcuts.toggleDictationDetail":
    "Pressione uma vez para começar e de novo para parar e inserir.",
  "shortcuts.toggleOff": "Desativado",
  "shortcuts.cancelDictationTitle": "Cancelar ditado",
  "shortcuts.cancelDictationDetail":
    "Pressione durante o ditado ou a transcrição para parar sem inserir.",
  "shortcuts.meetingsSection": "Reuniões",
  "shortcuts.meetingHint":
    "Pressione em qualquer app para iniciar uma reunião, e de novo para pará-la.",
  "shortcuts.transformsSection": "Transformações",
  "shortcuts.openTransforms": "Abrir Transformações",
  "shortcuts.voiceWindowSection": "Janela do Voice",
  "shortcuts.toggleSidebarTitle": "Mostrar/ocultar barra lateral",
  "shortcuts.openSettingsTitle": "Abrir Ajustes",
  "shortcuts.closeSettingsTitle": "Fechar Ajustes",
  "shortcuts.closeSettingsDetail": "Ou ⌘, novamente.",
  "shortcuts.searchHistoryTitle": "Buscar no histórico",
  "shortcuts.searchHistoryDetail": "No Início.",
  "shortcuts.goToSidebarItemTitle": "Ir para item da barra lateral",
  "shortcuts.goToSidebarItemDetail":
    "Vai para um item da barra lateral, ou dos Ajustes quando estiverem abertos, de cima para baixo.",
  "shortcuts.zoomInTitle": "Ampliar",
  "shortcuts.zoomOutTitle": "Reduzir",
  "shortcuts.actualSizeTitle": "Tamanho real",
  "shortcuts.pickerLabel": "Atalho",
  "shortcuts.pickerRecordingPlaceholder": "Digite um atalho",
  "shortcuts.pickerEmpty": "Nenhum",
  "shortcuts.pickerRemove": "Remover",
  "shortcuts.pickerRecordingHint":
    "Segure Control, Option ou Command e pressione uma tecla. Delete remove o atalho. Esc para a gravação.",
  "shortcuts.pickerIdleHint": "Clique para gravar um atalho.",
  "shortcuts.rightOption": "Option direita",
  "shortcuts.rightCommand": "Command direita",
  "shortcuts.keySpace": "Espaço",
  "shortcuts.keyNumbered": "Tecla {keycode}",
  "shortcuts.meetingShortcutTitle": "Iniciar ou parar uma reunião",
  "shortcuts.keyUnsupported": "Esta tecla não pode fazer parte de um atalho.",
  "shortcuts.needsModifier": "Segure Control, Option ou Command junto com a tecla.",
  "shortcuts.systemShortcut": "{shortcut} é um atalho do sistema. Escolha outro.",
  "shortcuts.alreadyUsed": "{name} já usa {shortcut}.",
  "shortcuts.rightOptionDictates":
    "A tecla Option direita inicia o ditado. Este atalho funciona pela tecla Option esquerda.",
  "shortcuts.rightCommandDictates":
    "A tecla Command direita inicia o ditado. Este atalho funciona pela tecla Command esquerda.",
  "shortcuts.optionReplacesCharacter":
    "Atalhos com Option substituem o caractere que essa combinação digita em outros apps.",
  "shortcuts.optionTypesCharacter":
    "{shortcut} digita {character} no seu layout de teclado. Este atalho o substitui em outros apps.",
  "shortcuts.rightOptionNote":
    "A tecla Option direita com uma letra digita caracteres no seu layout de teclado. Cada uma inicia e cancela o ditado. Digite-os com a tecla Option esquerda.",
  "shortcuts.rightOptionNoteExamples":
    "A tecla Option direita com uma letra digita caracteres como {examples} no seu layout de teclado. Cada uma inicia e cancela o ditado. Digite-os com a tecla Option esquerda.",
  "shortcuts.listAnd": "{items} e {last}",
} as const satisfies Messages<typeof source>;
