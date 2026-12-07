import type { CleanRequest, CleanResult, CleanupStyle } from "@voice/cleanup";
import type { ModelSource } from "@voice/cleanup/download";

import type { ModelStatus } from "../shared/api.ts";
import { wantsS1Mini } from "../shared/dictation-language.ts";
import { modelById } from "../shared/models.ts";
import { createS1MiniProcess, type CleanupEngine } from "./cleanup-engine.ts";
import { forkUtility } from "./engine-process.ts";
import { dictating } from "./session.ts";
import type { AppState } from "./store.ts";
import { uiText } from "./ui-text.ts";

export type CleanupModule = Pick<
  typeof import("@voice/cleanup/download"),
  "downloadModel" | "findModel" | "removeModel"
> & {
  source: ModelSource;
  createS1Mini(options: { modelPath: string; onLost: (message: string) => void }): CleanupEngine;
};

export type Cleanup = {
  loadIfDownloaded(): Promise<void>;
  install(): Promise<void>;
  uninstall(): Promise<void>;
  unload(): Promise<void>;
  loaded(): boolean;
  clean(raw: string, style: CleanupStyle, request: Required<CleanRequest>): Promise<CleanResult>;
  dispose(): Promise<void>;
};

type CleanupOptions = {
  modelsDir: string;
  baseUrl?: string | undefined;
  shouldLoad: () => boolean;
  onStatus: (status: ModelStatus) => void;
  log: (message: string) => void;
  loadModule?: () => Promise<CleanupModule>;
};

async function importModule(log: (message: string) => void): Promise<CleanupModule> {
  const [{ downloadModel, findModel, removeModel, S1_MINI }, { utilityProcess }] =
    await Promise.all([import("@voice/cleanup/download"), import("electron")]);
  const fork = forkUtility(utilityProcess, {
    entry: "cleanup-engine-worker.cjs",
    serviceName: "Voice cleanup",
    tag: "cleanup",
    log,
  });
  return {
    downloadModel,
    findModel,
    removeModel,
    source: S1_MINI,
    createS1Mini: (options) => createS1MiniProcess({ ...options, fork }),
  };
}

const WARM_UP_TEXT = "um so this is a quick warm up";
const WARM_UP_STYLE: CleanupStyle = { style: "formal", layout: "general" };

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const { name } = modelById.cleanup;

type Model =
  | { phase: "none" }
  | { phase: "loading"; model: CleanupEngine }
  | { phase: "loaded"; model: CleanupEngine }
  | { phase: "disposed" };

const held = (model: Model): model is Extract<Model, { model: CleanupEngine }> =>
  model.phase === "loading" || model.phase === "loaded";

export function followSettings(
  cleanup: Pick<Cleanup, "loadIfDownloaded" | "unload" | "loaded">,
  state: AppState,
  previous: AppState,
) {
  const wanted = wantsS1Mini(state.settings);
  if (wanted && !wantsS1Mini(previous.settings)) {
    void cleanup.loadIfDownloaded();
  } else if (
    !wanted &&
    !dictating(state.session) &&
    (wantsS1Mini(previous.settings) || cleanup.loaded())
  ) {
    void cleanup.unload();
  }
}

export function createCleanup(options: CleanupOptions): Cleanup {
  const loadModule = options.loadModule ?? (() => importModule(options.log));
  let model: Model = { phase: "none" };
  let chain: Promise<void> = Promise.resolve();
  const installs = new Set<AbortController>();

  const owns = (candidate: CleanupEngine) => held(model) && model.model === candidate;

  function cancelInstalls(reason: string) {
    for (const controller of installs) controller.abort(new Error(reason));
  }

  function serialize(work: () => Promise<void>) {
    const run = chain.then(work);
    chain = run.catch(() => undefined);
    return run;
  }

  function claimIdle(): boolean {
    if (model.phase === "disposed") model = { phase: "none" };
    return model.phase === "none";
  }

  function disposeThen(work: () => Promise<void> = async () => {}) {
    const current = model;
    model = { phase: "disposed" };
    const freed = held(current) ? current.model.dispose() : Promise.resolve();
    return serialize(async () => {
      await freed;
      await work();
    });
  }

  async function loadModel(module: CleanupModule, modelPath: string) {
    if (!options.shouldLoad()) {
      options.onStatus({ state: "installed" });
      return;
    }
    if (model.phase !== "none") return;
    options.onStatus({ state: "loading" });
    let created: CleanupEngine | undefined;
    let warmedUp = false;
    try {
      const candidate = module.createS1Mini({
        modelPath,
        onLost: (lostMessage) => {
          if (!owns(candidate)) return;
          model = { phase: "none" };
          if (!warmedUp) {
            options.log(`cleanup: model lost while loading (${lostMessage})`);
            options.onStatus({ state: "failed", message: uiText("cleanupLoadFailed") });
            return;
          }
          options.log(`cleanup: model lost (${lostMessage}), reloading`);
          void serialize(loadIfOnDisk);
        },
      });
      created = candidate;
      model = { phase: "loading", model: created };
      await created.load();
    } catch (error) {
      if (created) {
        if (!owns(created)) return;
        model = { phase: "none" };
        await created.dispose();
      }
      options.log(`cleanup: load failed (${message(error)})`);
      options.onStatus({ state: "failed", message: uiText("cleanupLoadFailed") });
      return;
    }
    if (!owns(created)) return;
    model = { phase: "loaded", model: created };
    await created.clean(WARM_UP_TEXT, WARM_UP_STYLE).catch(() => undefined);
    if (!owns(created)) return;
    warmedUp = true;
    options.onStatus({ state: "ready" });
  }

  async function loadIfOnDisk() {
    if (!claimIdle()) return;
    const module = await loadModule();
    const modelPath = await module.findModel({ dir: options.modelsDir, source: module.source });
    if (modelPath === undefined) {
      options.onStatus({ state: "missing" });
      return;
    }
    await loadModel(module, modelPath);
  }

  return {
    loadIfDownloaded: () => serialize(loadIfOnDisk),
    install: () => {
      const controller = new AbortController();
      installs.add(controller);
      return serialize(async () => {
        try {
          if (controller.signal.aborted || !claimIdle()) return;
          options.onStatus({ state: "downloading", progress: 0 });
          const module = await loadModule();
          if (controller.signal.aborted) return;
          let modelPath: string;
          try {
            modelPath = await module.downloadModel({
              dir: options.modelsDir,
              source: module.source,
              baseUrl: options.baseUrl,
              onProgress: (progress) => options.onStatus({ state: "downloading", progress }),
              signal: controller.signal,
            });
          } catch (error) {
            if (!controller.signal.aborted) {
              options.log(`cleanup: download failed (${message(error)})`);
              options.onStatus({
                state: "failed",
                message: uiText("models.installFailed", { name }),
              });
            }
            return;
          }
          if (controller.signal.aborted) return;
          await loadModel(module, modelPath);
        } finally {
          installs.delete(controller);
        }
      });
    },
    uninstall: () => {
      cancelInstalls("Download cancelled");
      return disposeThen(async () => {
        const module = await loadModule();
        try {
          await module.removeModel({ dir: options.modelsDir, source: module.source });
        } catch (error) {
          options.log(`cleanup: uninstall failed (${message(error)})`);
          options.onStatus({
            state: "failed",
            message: uiText("models.uninstallFailed", { name }),
          });
          return;
        }
        options.onStatus({ state: "missing" });
      });
    },
    unload: () => disposeThen(loadIfOnDisk),
    loaded: () => model.phase === "loaded",
    clean(raw, style, request) {
      if (model.phase !== "loaded") return Promise.reject(new Error("cleanup model is not ready"));
      return model.model.clean(raw, style, request);
    },
    dispose: () => {
      cancelInstalls("Voice is closing");
      return disposeThen();
    },
  };
}
