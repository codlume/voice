import type { Settings } from "./api.ts";
import { wantsS1Mini } from "./dictation-language.ts";

export type BusyDuring = "dictation" | "transform";

export const models = [
  {
    id: "asr",
    kind: "models.asrKind",
    name: "Parakeet",
    vendor: "NVIDIA",
    size: "480 MB",
    busyDuring: "dictation",
    wanted: () => true,
  },
  {
    id: "cleanup",
    kind: "models.cleanupKind",
    name: "S1-mini",
    vendor: "Superwhisper",
    size: "480 MB",
    busyDuring: null,
    wanted: (settings: Settings) => wantsS1Mini(settings),
  },
  {
    id: "transform",
    kind: "models.transformKind",
    name: "Gemma 4 E2B",
    vendor: "Google",
    size: "3.1 GB",
    busyDuring: "transform",
    wanted: (settings: Settings) => settings.transforms.enabled,
  },
] as const;

export type Model = (typeof models)[number];
export type ModelId = Model["id"];

export const modelById: { [Id in ModelId]: Extract<Model, { id: Id }> } = {
  asr: models[0],
  cleanup: models[1],
  transform: models[2],
};
