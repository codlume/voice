import type { S1Mini } from "@voice/cleanup";
import { LANGUAGES } from "@voice/cleanup/language";
import { LAYOUTS, WRITING_STYLES } from "@voice/cleanup/style";
import * as Schema from "effect/Schema";

import {
  createEngineProcess,
  serveEngine,
  type ForkEngine,
  type ParentPort,
} from "./engine-process.ts";
import { uiText } from "./ui-text.ts";

export type CleanupEngine = Pick<S1Mini, "load" | "clean" | "dispose">;

const CleanSchema = Schema.Struct({
  type: Schema.Literal("clean"),
  id: Schema.Int,
  raw: Schema.String,
  style: Schema.Struct({
    style: Schema.Literals(WRITING_STYLES),
    layout: Schema.Literals(LAYOUTS),
  }),
  language: Schema.optionalKey(Schema.Literals(LANGUAGES)),
  budgetMs: Schema.optionalKey(Schema.Finite),
});
const ResultSchema = Schema.Struct({
  text: Schema.String,
  chunks: Schema.Finite,
  cleaned: Schema.Finite,
  queueMs: Schema.Finite,
  generateMs: Schema.Finite,
});

const decodeClean = Schema.decodeUnknownOption(CleanSchema);

export function serve(
  port: ParentPort,
  createEngine: (options: { modelPath: string }) => CleanupEngine,
) {
  serveEngine(port, {
    name: "cleanup model",
    create: createEngine,
    decodeWork: decodeClean,
    work: (engine, { type: _type, id: _id, raw, style, ...request }, signal) =>
      engine.clean(raw, style, { ...request, signal }),
  });
}

export function createS1MiniProcess({
  modelPath,
  fork,
  onLost,
}: {
  modelPath: string;
  fork: ForkEngine;
  onLost: (message: string) => void;
}): CleanupEngine {
  const engine = createEngineProcess<typeof CleanSchema.Type, typeof ResultSchema.Type>({
    name: "cleanup model",
    stoppedMessage: () => uiText("cleanupEngineStopped"),
    modelPath,
    fork,
    decodeResult: Schema.decodeUnknownOption(ResultSchema),
    onLost,
  });

  return {
    load: engine.load,
    clean: (raw, style, { signal, ...request } = {}) =>
      engine.run((id) => ({ type: "clean", id, raw, style, ...request }), signal),
    dispose: engine.dispose,
  };
}
