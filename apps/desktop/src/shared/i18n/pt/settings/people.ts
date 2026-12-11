import type { Messages } from "../../catalog.ts";
import type { people as source } from "../../settings/people.ts";

export const people = {
  "people.section": "Pessoas que você nomeou",
  "people.voiceNotRemembered": "Voz não lembrada",
  "people.voiceNoSamples": "Voz lembrada, ainda sem impressões de voz",
  "people.voiceSamples": {
    one: "Voz lembrada, {count} impressão de voz",
    many: "Voz lembrada, {count} de impressões de voz",
    other: "Voz lembrada, {count} impressões de voz",
  },
  "people.recognizeOffTitle": "Reconhecer vozes está desativado",
  "people.recognizeOffDetail":
    "As vozes não são lembradas nem reconhecidas até você ativar Reconhecer vozes nos ajustes de reuniões.",
  "people.meetingSettingsButton": "Ajustes de reuniões…",
  "people.emptyTitle": "Ninguém ainda",
  "people.emptyDescription": "As pessoas que você nomear em uma reunião aparecem aqui.",
  "people.readFailed": "Não foi possível ler as pessoas que você nomeou.",
  "people.retry": "Tentar de novo",
  "people.changeFailed": "Não foi possível alterar esta pessoa.",
  "people.rename": "Renomear",
  "people.nameLabel": "Nome",
  "people.save": "Salvar",
  "people.cancel": "Cancelar",
  "people.rememberButton": "Lembrar voz…",
  "people.rememberTitle": "Lembrar a voz de {name}?",
  "people.rememberDescription":
    "Sempre que você nomeia {name} em uma reunião, o Voice guarda uma impressão de voz, alguns números que descrevem como a pessoa soa, para que reuniões seguintes possam nomeá-la. Guarda até 8, somente neste Mac.",
  "people.rememberConsent": "{name} concordou em ter a voz lembrada",
  "people.rememberConfirm": "Lembrar voz",
  "people.forgetButton": "Esquecer voz…",
  "people.forgetTitle": "Esquecer a voz de {name}?",
  "people.forgetDescription":
    "Todas as impressões de voz de {name} são excluídas, e reuniões seguintes deixam de nomear a pessoa pela voz. O nome continua. Esta ação não pode ser desfeita.",
  "people.forgetConfirm": "Esquecer voz",
  "people.deleteButton": "Excluir…",
  "people.deleteTitle": "Excluir {name}?",
  "people.deleteDescription":
    "{name} e suas impressões de voz são excluídos deste Mac. Os nomes em reuniões anteriores continuam. Esta ação não pode ser desfeita.",
  "people.deleteConfirm": "Excluir",
} as const satisfies Messages<typeof source>;
