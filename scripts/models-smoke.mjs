import { existsSync, lstatSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { models as registry } from "../apps/desktop/src/shared/models.ts";
import { modelsDir } from "../native/voice-helper/scripts/helper.mjs";
import {
  assert,
  launchVoice,
  modelFiles,
  Page,
  prepareUserData,
  releaseUserData,
  snapshotStream,
  stopChildren,
  stopChildrenOnSignal,
} from "./voice-app.mjs";

const shots = process.env.VOICE_SMOKE_SHOTS;
const names = Object.fromEntries(registry.map((model) => [model.id, model.name]));

const note = (message) => console.error(`[models-smoke] ${message}`);
const linked = (path) => {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
};

const button = (label) =>
  `document.querySelector(${JSON.stringify(`button[aria-label="${label}"]`)})`;
const settingsNavButton = (text) =>
  `[...document.querySelectorAll("[data-app-modal] nav button")].find((b) => b.textContent.trim() === ${JSON.stringify(text)})`;
const enabled = (find) => `(${find})?.disabled === false`;
// Install reports 0% before it checks the file on disk, so any other download status is a fetch.
const fetching = (status) => status.state === "downloading" && status.progress !== 0;

stopChildrenOnSignal();
const cache = modelsDir();
const userData = await prepareUserData("voice-models-smoke");
const models = join(userData, "models");
writeFileSync(join(userData, "settings.json"), JSON.stringify({ dictationLanguage: "en" }));

try {
  const { ports } = launchVoice(userData);
  const { DevTools: port } = await ports;
  const page = await Page.connect(port, "hub.html");
  const snapshots = await snapshotStream(page);
  const untilModels = (predicate, label) =>
    snapshots
      .waitFor((s) => predicate(s.models), { timeoutMs: 180_000, label })
      .catch((error) => {
        throw new Error(`${error.message}: ${JSON.stringify(snapshots.items.at(-1)?.models)}`);
      });
  const untilPage = async (condition, label) => {
    const met = await page.evaluate(`new Promise((resolve) => {
      const observer = new MutationObserver(() => check());
      const timer = setTimeout(() => done(false), 10000);
      const done = (value) => { observer.disconnect(); clearTimeout(timer); resolve(value); };
      const check = () => { if (${condition}) done(true); };
      observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      check();
    })`);
    assert(met, label);
  };
  const click = (find, label) =>
    untilPage(
      `(() => { const el = ${find}; if (el?.disabled !== false) return false; el.click(); return true; })()`,
      label,
    );
  const mainText = "document.querySelector('main').innerText";
  const settingsText = "document.querySelector('[data-app-modal]').innerText";
  const shot = async (name) => {
    if (!shots) return;
    const { data } = await page.call("Page.captureScreenshot", { format: "png" });
    writeFileSync(`${shots}-${name}.png`, Buffer.from(data, "base64"));
  };
  // A closed dialog stays mounted until its exit transition ends, and a window hidden behind
  // other apps runs no transitions, so only an open dialog counts.
  const openDialog = '[role="alertdialog"][data-open]';
  const dialogButton = (text) =>
    `[...document.querySelectorAll('${openDialog} button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)})`;
  const answerDialog = async (choice) => {
    await click(dialogButton(choice), `confirmation dialog offers ${choice}`);
    await untilPage(`!document.querySelector('${openDialog}')`, "confirmation dialog closes");
  };

  await untilModels(
    (m) => m.asr.state === "ready" && m.cleanup.state === "ready",
    "both models loaded",
  );
  await click(button("Settings"), "Settings opens");
  await click(settingsNavButton("Models"), "Models page opens");
  await untilPage(`${settingsText}.includes("Speech recognition")`, "Models page renders");
  await shot("installed");

  await page.evaluate("window.voice.updateSettings({ cleanup: { enabled: false } })");
  await untilModels((m) => m.cleanup.state === "installed", "cleanup off reports installed");
  await untilPage(
    `${settingsText}.includes("Loads when text cleanup is on")`,
    "cleanup-off row text",
  );
  await shot("cleanup-off");
  await page.evaluate("window.voice.updateSettings({ cleanup: { enabled: true } })");
  await untilModels((m) => m.cleanup.state === "ready", "cleanup on loads again");
  note("cleanup off unloads, on reloads");
  await page.evaluate('window.voice.updateSettings({ dictationLanguage: "pl" })');
  await untilModels((m) => m.cleanup.state === "installed", "a non-English language unloads");
  await untilPage(
    `${settingsText}.includes("Loads when the dictation language is English or Auto-detect")`,
    "non-English row text",
  );
  await page.evaluate('window.voice.updateSettings({ dictationLanguage: "en" })');
  await untilModels((m) => m.cleanup.state === "ready", "English loads cleanup again");
  note("non-English language unloads, English reloads");

  const uninstallCleanup = button(`Uninstall ${names.cleanup}`);
  const beforeCancel = snapshots.items.length;
  await click(uninstallCleanup, "cleanup Uninstall clickable");
  await answerDialog("Cancel");
  await untilPage(enabled(uninstallCleanup), "cancelled uninstall settles");
  const afterCancel = await page.evaluate("window.voice.getSnapshot()");
  assert(
    [...snapshots.items.slice(beforeCancel), afterCancel].every(
      (s) => s.models.cleanup.state === "ready",
    ),
    "Cancel keeps the cleanup model loaded",
  );
  assert(linked(join(models, modelFiles.cleanup)), "Cancel keeps the cleanup file");
  note("cancel keeps the model");

  for (const id of ["cleanup", "asr"]) {
    await click(button(`Uninstall ${names[id]}`), `${id} Uninstall clickable`);
    await answerDialog("Uninstall");
    await untilModels((m) => m[id].state === "missing", `${id} missing`);
    assert(!linked(join(models, modelFiles[id])), `${id} link removed`);
    assert(existsSync(join(cache, modelFiles[id])), `${id} cache left intact`);
    note(`${id} uninstalled, cache intact`);
  }
  await untilPage(
    `${settingsText}.split("Not installed").length === 3`,
    "both rows say Not installed",
  );
  await shot("uninstalled");

  await click(button("Close settings"), "Settings closes");
  await untilPage(`${mainText}.includes("Not downloaded")`, "Home checklist offers the download");
  await shot("home-uninstalled");
  await click(button("Settings"), "Settings opens again");
  await click(settingsNavButton("Models"), "Models page opens again");

  // The voice detector went with the speech model, and comes back with it from the cache.
  for (const id of ["cleanup", "asr", "voice"])
    symlinkSync(join(cache, modelFiles[id]), join(models, modelFiles[id]));
  for (const id of ["cleanup", "asr"]) {
    await click(button(`Install ${names[id]}`), `${id} Install clickable`);
    const { models: settled } = await untilModels(
      (m) => ["ready", "installed", "failed"].includes(m[id].state) || fetching(m[id]),
      `${id} reinstalled`,
    );
    assert(
      settled[id].state === "ready",
      `${id} loads again from the linked file, without a download: ${JSON.stringify(settled[id])}`,
    );
    note(`${id} reinstalled`);
  }
  await untilPage(`!${settingsText}.includes("Not installed")`, "both rows installed again");
  await shot("reinstalled");
  page.close();
  note("ok");
} finally {
  await stopChildren();
  await releaseUserData(userData, { remove: true });
}
