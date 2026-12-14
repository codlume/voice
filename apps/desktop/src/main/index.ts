import { readFileSync } from "node:fs";
import * as NodePath from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";

import {
  app,
  BrowserWindow,
  clipboard,
  ClipboardItem,
  dialog,
  Menu,
  nativeTheme,
  powerMonitor,
  screen,
  session,
  shell,
  Tray,
  type WebContents,
  type WebPreferences,
} from "electron";
import * as Option from "effect/Option";
import type * as ElectronUpdater from "electron-updater";

import {
  Channel,
  DIAGNOSTICS_ARGUMENT,
  pillTakesClicks,
  type LoginItem,
  type PermissionKind,
  type PillApi,
  type RestartRequest,
  type Settings,
  VOICE_URL_SCHEME,
} from "../shared/api.ts";
import { wantsS1Mini } from "../shared/dictation-language.ts";
import { copyText } from "../shared/history.ts";
import { uiLocale } from "../shared/i18n/locale.ts";
import { liveMeeting, type MeetingId } from "../shared/meetings.ts";
import type { BusyDuring, Model, ModelId } from "../shared/models.ts";
import { trafficLightPosition } from "../shared/titlebar.ts";
import { windowBackground } from "../shared/window-background.ts";
import { runsAfterDictation } from "../shared/transforms.ts";
import { nextZoomLevel, zoomFactor } from "../shared/zoom.ts";
import { authSessionStored, authStored } from "./account-storage.ts";
import {
  SIGN_IN_TIMEOUT_MS,
  callbackUrlFromArgv,
  createAccount,
  resolveApiUrl,
} from "./account.ts";
import { activity, whenIdle, whenSpeechModelSettles, whenTranscriptArrives } from "./activity.ts";
import { createCleanup, followSettings } from "./cleanup.ts";
import { errorType, type Log } from "./diagnostics-scrub.ts";
import { startDiagnostics } from "./diagnostics.ts";
import { createDockSync } from "./dock.ts";
import type * as SentryEntry from "./sentry.ts";
import { ASR_PREPARING_AFTER_MS, createDictation, type Dictation } from "./dictation.ts";
import { findHelperCrash } from "./helper-crash.ts";
import { startHelper, type Helper } from "./helper.ts";
import { hotkeyConfigure } from "./hotkey-config.ts";
import { registerHubCommands, type HubCommandDeps } from "./hub-commands.ts";
import { hubMinimumSize, hubWindowSize } from "./hub-window.ts";
import { createHistory } from "./history.ts";
import { noMeetingFocus } from "./meeting-focus.ts";
import { createMeetingsApp, type MeetingsApp } from "./meetings-app.ts";
import { createInsights } from "./insights.ts";
import { createInstalledApps, type InstalledApps } from "./installed-apps.ts";
import type { Commands } from "./ipc.ts";
import { packagedHelperEnv, refusedLaunchArguments } from "./launch-guard.ts";
import { denyPermissions, lockNavigation, pageUrl, type Page } from "./lockdown.ts";
import { createApplicationMenu } from "./menu.ts";
import { createMicrophoneTest, type MicrophoneTest } from "./microphone-test.ts";
import { decodeTarget } from "./protocol.ts";
import { publish } from "./publish.ts";
import { idle } from "./session.ts";
import { createSettingsQueue, type SettingsQueue } from "./settings-queue.ts";
import { applyPatch, openSettings } from "./settings.ts";
import { createStore, pillSnapshot, type AppState } from "./store.ts";
import { accessFor } from "../shared/access.ts";
import { createStartGuard, signInGateEnabled } from "./access.ts";
import { createTrayIcon } from "./tray-icon.ts";
import { trayMenuTemplate, trayStatus, type TrayStatus } from "./tray.ts";
import { setUiLocale, uiText, type PlainMessageKey } from "./ui-text.ts";
import { createTransformModel } from "./transform-model.ts";
import { createTransforms, followTransformSettings, type Transforms } from "./transforms.ts";
import { idleRun } from "./transform-run.ts";
import { acceptRestart, createUpdates, parseReleaseConfig } from "./updates.ts";

// The window sits on the bottom of the work area and leaves room for the capsule's shadow. The
// capsule's bottom edge is 20px above the work area, set by the pill frame's bottom padding.
const PILL_WIDTH = 320;
const PILL_HEIGHT = 60;
const PERMISSION_POLL_MS = 2000;
const SHUTDOWN_TIMEOUT_MS = 3000;
const DIAGNOSTICS_FLUSH_MS = 1000;

const UNINSTALL_WHILE_LOADING: Record<ModelId, PlainMessageKey> = {
  asr: "modelUninstallLoadingAsr",
  cleanup: "modelUninstallLoadingCleanup",
  transform: "modelUninstallLoadingTransform",
};
const UNINSTALL_WHILE_BUSY: Record<BusyDuring, PlainMessageKey> = {
  dictation: "modelUninstallWhileDictating",
  transform: "modelUninstallWhileTransforming",
};
const PERMISSION_PANES: Record<PermissionKind, string> = {
  microphone: "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone",
  accessibility: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
  systemAudio: "x-apple.systempreferences:com.apple.preference.security?Privacy_AudioCapture",
  calendar: "x-apple.systempreferences:com.apple.preference.security?Privacy_Calendars",
};

const development = !app.isPackaged;
const testMode = development && process.env.VOICE_HELPER_TEST === "1";

// safeStorage names its Keychain item after the app, so the rename keeps development off "Voice
// Safe Storage". All of this has to run before ready, because Electron reads the name when its main
// loop starts and the single instance lock lives under userData.
if (development) {
  app.setName("Voice Dev");
  app.setPath("userData", NodePath.join(app.getPath("appData"), "Voice Development"));
  if (testMode && process.env.VOICE_USER_DATA_DIR) {
    app.setPath("userData", process.env.VOICE_USER_DATA_DIR);
    // The stock Electron that verify and e2e launch would get a Keychain prompt for the Voice Dev
    // item, and an agent cannot answer it.
    app.commandLine.appendSwitch("use-mock-keychain");
  }
}

const signInUrlFile = testMode ? NodePath.join(app.getPath("userData"), "sign-in-url.txt") : null;
const testTimeoutMs = testMode ? Number(process.env.VOICE_SIGN_IN_TIMEOUT_MS) : Number.NaN;
const signInTimeoutMs =
  Number.isSafeInteger(testTimeoutMs) && testTimeoutMs > 0 ? testTimeoutMs : SIGN_IN_TIMEOUT_MS;

function helperBinary(): string {
  if (!development) return NodePath.join(process.resourcesPath, "bin", "voice-helper");
  return (
    process.env.VOICE_HELPER_PATH ??
    NodePath.join(app.getAppPath(), "../../native/voice-helper/.build/debug/voice-helper")
  );
}

function helperEnv(): NodeJS.ProcessEnv {
  return development ? process.env : packagedHelperEnv(process.env);
}

// A development build would register the bare Electron binary to open at login.
function readLoginItem(): LoginItem {
  if (development) return "unavailable";
  const { status } = app.getLoginItemSettings();
  if (status === "enabled") return "on";
  if (status === "requires-approval") return "needsApproval";
  return "off";
}

// macOS delivers a launch by URL only to a listener that exists before ready.
let handleCallbackUrl: (url: string) => void = () => {};
app.on("open-url", (event, url) => {
  event.preventDefault();
  handleCallbackUrl(url);
});

// Test runs launch the stock Electron.app, which does not declare the scheme. Making it the
// default handler would take the sign-in link away from a Voice that can receive it.
function receivesCallbackUrls(): boolean {
  if (!development) return true;
  try {
    const info = readFileSync(NodePath.join(process.execPath, "../../Info.plist"), "utf8");
    return info.includes(`<string>${VOICE_URL_SCHEME}</string>`);
  } catch {
    return false;
  }
}

const rendererDir = NodePath.join(__dirname, "../dist/renderer");

function loadPage(window: BrowserWindow, page: Page) {
  window
    .loadURL(pageUrl(page, { development, env: process.env, rendererDir }))
    .catch((error: unknown) => console.log(`[voice] ${page}: load failed (${String(error)})`));
}

// A message sent while the hub is still loading would reach the old document and be lost.
function sendWhenLoaded(contents: WebContents, send: (contents: WebContents) => void) {
  const sendIfLive = () => {
    if (!contents.isDestroyed()) send(contents);
  };
  if (contents.isLoading()) contents.once("did-finish-load", sendIfLive);
  else sendIfLive();
}

function createPillWindow(webPreferencesFor: (page: Page) => WebPreferences) {
  const pill = new BrowserWindow({
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    // A panel already joins every Space and floats over fullscreen apps. Calling
    // setVisibleOnAllWorkspaces for that would also drop Voice from the Dock and Cmd-Tab.
    type: "panel",
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    show: false,
    // Chromium shares one zoom level between pages on the same host, as the dev server serves both
    // windows; "isolated" keeps the pill out of it however the pages load.
    webPreferences: { ...webPreferencesFor("pill"), zoomMode: "isolated" },
  });
  pill.setAlwaysOnTop(true, "screen-saver");
  pill.setIgnoreMouseEvents(true);
  pill.once("ready-to-show", () => pill.showInactive());
  loadPage(pill, "pill");
  return pill;
}

function positionPill(pill: BrowserWindow) {
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  pill.setBounds({
    x: Math.round(workArea.x + (workArea.width - PILL_WIDTH) / 2),
    y: workArea.y + workArea.height - PILL_HEIGHT,
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
  });
}

function applyZoom(hub: BrowserWindow, zoomLevel: number) {
  hub.webContents.setZoomLevel(zoomLevel);
  if (process.platform === "darwin") hub.setWindowButtonPosition(trafficLightPosition(zoomLevel));
  const minimum = hubMinimumSize(zoomLevel);
  hub.setMinimumSize(minimum.width, minimum.height);
  const bounds = hub.getBounds();
  if (bounds.width >= minimum.width && bounds.height >= minimum.height) return;
  const { workArea } = screen.getDisplayMatching(bounds);
  const width = Math.min(Math.max(bounds.width, minimum.width), workArea.width);
  const height = Math.min(Math.max(bounds.height, minimum.height), workArea.height);
  hub.setBounds({
    x: Math.max(workArea.x, Math.min(bounds.x, workArea.x + workArea.width - width)),
    y: Math.max(workArea.y, Math.min(bounds.y, workArea.y + workArea.height - height)),
    width,
    height,
  });
}

const dictationGranted = ({ permissions }: AppState) =>
  permissions.microphone === "granted" && permissions.accessibility === "granted";
const systemAudioSettled = ({ permissions }: AppState) =>
  permissions.systemAudio === "granted" || permissions.systemAudio === "unavailable";

async function main() {
  const userData = app.getPath("userData");
  const modelsDir = NodePath.join(userData, "models");
  console.log(`[voice] userData ${userData}`);

  const manifest: unknown = JSON.parse(
    readFileSync(NodePath.join(app.getAppPath(), "package.json"), "utf8"),
  );
  const release =
    !development && typeof manifest === "object" && manifest !== null && "voiceRelease" in manifest
      ? parseReleaseConfig(manifest.voiceRelease)
      : null;
  const installedChannel = release?.channel ?? "stable";
  const testCheckIntervalMs = testMode ? Number(process.env.VOICE_AUTH_SESSION_CHECK_MS) : 0;
  const gate = signInGateEnabled({ development, release, env: process.env });
  const account = createAccount({
    apiUrl: resolveApiUrl({ development, release, env: process.env }),
    development,
    hasStoredAuthSession: () => authSessionStored(userData, installedChannel),
    hasStoredAuth: () => authStored(userData, installedChannel),
    ...(testCheckIntervalMs > 0 && { checkIntervalMs: testCheckIntervalMs }),
    createClient: (apiUrl) =>
      import("./account-client.ts").then((m) =>
        m.createVoiceAuthClient({
          apiUrl,
          log,
          installedChannel,
          ...(signInUrlFile && { signInUrlFile }),
        }),
      ),
    idle: () =>
      activity(store.state) === "idle" && liveMeeting(meetingsApp.store.state().meetings) === null,
    signInTimeoutMs,
    onChange: (value) =>
      store.update((s) => ({ ...s, account: value, access: accessFor(value, gate) })),
    log: (message, entry) => log(message, entry),
  });
  handleCallbackUrl = account.handleCallbackUrl;
  const systemLanguages = app.getPreferredSystemLanguages();
  const settingsFile = openSettings(NodePath.join(userData, "settings.json"), {
    defaultChannel: installedChannel,
    log: (message, entry) => log(message, entry),
  });
  const { settings } = settingsFile;
  setUiLocale(uiLocale(settings.uiLanguage, systemLanguages));
  let lifecycle: "running" | "stopping" | "stopped" | "failed" = "running";
  let settingsQueue: SettingsQueue;

  const store = createStore({
    session: idle,
    transform: idleRun,
    meeting: noMeetingFocus,
    permissions: {
      microphone: "notDetermined",
      accessibility: "notDetermined",
      systemAudio: "notDetermined",
      calendar: "notDetermined",
    },
    speakerModel: "missing",
    loginItem: "unavailable",
    models: {
      asr: { state: "missing" },
      cleanup: { state: "missing" },
      transform: { state: "missing" },
    },
    settings,
    systemLanguages,
    updates: {
      version: app.getVersion(),
      installedChannel,
      channel: settings.updateChannel,
      status:
        release && process.platform === "darwin" && process.arch === "arm64"
          ? { kind: "idle" }
          : {
              kind: "disabled",
              reason: uiText(development ? "updatesDisabledDevelopment" : "updatesUnavailable"),
            },
    },
    microphones: { kind: "loading" },
    microphoneTest: { kind: "off" },
    optionCharacters: {},
    account: account.state,
    access: accessFor(account.state, gate),
    signInGate: gate,
    signInNotice: false,
  });

  // The SDK has to start before ready, so the consent read at launch decides whether it runs.
  const diagnostics = startDiagnostics({
    loadSdk: (): typeof SentryEntry => require(NodePath.join(__dirname, "sentry.cjs")),
    dsn: process.env.VOICE_SENTRY_DSN ?? "",
    release: `voice@${app.getVersion()}`,
    environment: development ? "development" : installedChannel,
    tracesSampleRate: development ? 1 : 0.2,
    consent: () => store.state.settings.diagnostics,
    crashDumpsDir: app.getPath("crashDumps"),
    findHelperCrash: (pid) =>
      findHelperCrash(pid, {
        dir: NodePath.join(app.getPath("home"), "Library", "Logs", "DiagnosticReports"),
        since: Date.now() - 10_000,
        timeoutMs: 10_000,
        intervalMs: 500,
      }),
  });
  const log: Log = (message, entry) => {
    console.log(`[voice] ${message}`);
    if (entry) diagnostics.log(entry);
  };
  const background = (what: string, work: Promise<unknown>) => {
    work.catch((error: unknown) =>
      log(`${what} failed (${String(error)})`, {
        message: "background task failed",
        level: "warn",
        attributes: { "task.name": what, "error.type": errorType(error) },
      }),
    );
  };
  const webPreferencesFor = (page: Page): WebPreferences => ({
    preload: NodePath.join(__dirname, `${page}-preload.cjs`),
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    additionalArguments: diagnostics.active ? [DIAGNOSTICS_ARGUMENT] : [],
  });

  // The user can change Login Items in System Settings, so macOS owns this state.
  function refreshLoginItem() {
    const loginItem = readLoginItem();
    store.update((s) => (s.loginItem === loginItem ? s : { ...s, loginItem }));
  }

  app.on("web-contents-created", (_event, contents) => lockNavigation(contents));
  await app.whenReady();
  denyPermissions(session.defaultSession);
  nativeTheme.themeSource = settings.theme;
  refreshLoginItem();
  if (!settings.showInDock) app.dock?.hide();

  const cleanup = createCleanup({
    modelsDir,
    baseUrl: testMode ? process.env.VOICE_CLEANUP_MODEL_URL : undefined,
    shouldLoad: () => wantsS1Mini(store.state.settings),
    onStatus: (status) => store.update((s) => ({ ...s, models: { ...s.models, cleanup: status } })),
    log,
  });
  const transformModel = createTransformModel({
    modelsDir,
    keepLoaded: () => runsAfterDictation(store.state.settings.transforms),
    onStatus: (status) =>
      store.update((s) => ({ ...s, models: { ...s.models, transform: status } })),
    log,
  });

  let hub: BrowserWindow | undefined;
  const pill = createPillWindow(webPreferencesFor);
  positionPill(pill);

  let dictation: Dictation;
  let transforms: Transforms;
  let microphoneTest: MicrophoneTest;
  let installedApps: InstalledApps;
  let meetingsApp: MeetingsApp;
  let sentHotkeys: ReturnType<typeof hotkeyConfigure> | null = null;
  const liveHub = () => (hub && !hub.isDestroyed() ? hub : undefined);
  const hubFocused = () => liveHub()?.isFocused() ?? false;
  const hotkeys = () => hotkeyConfigure(store.state.settings, hubFocused());
  function syncHotkeys() {
    const next = hotkeys();
    if (sentHotkeys && isDeepStrictEqual(next, sentHotkeys)) return;
    sentHotkeys = next;
    helper.send(next);
  }
  const helper: Helper = startHelper({
    binary: helperBinary(),
    modelsDir,
    stateDir: userData,
    env: helperEnv(),
    onEvent: (event) => {
      if (lifecycle !== "running") {
        if (store.state.session.phase === "transcribing") dictation.onHelperEvent(event);
        return;
      }
      dictation.onHelperEvent(event);
      if (event.type === "permissions" && !permissionsReported) {
        permissionsReported = true;
        refreshTray(store.state);
      }
      transforms.onHelperEvent(event);
      microphoneTest.onHelperEvent(event);
      installedApps.onHelperEvent(event);
      meetingsApp.onHelperEvent(event);
    },
    onExit: (exit) => {
      if (lifecycle === "running") {
        diagnostics.helperExited(exit);
        store.update((s) => ({
          ...s,
          microphones: {
            kind: "unavailable",
            message: uiText("microphonesReconnecting"),
          },
        }));
        dictation.dispatch({ type: "helperExited" });
        transforms.dispatch({ type: "helperExited" });
        microphoneTest.helperExited();
        installedApps.helperExited();
        meetingsApp.helperExited();
      } else if (lifecycle === "stopping") {
        dictation.dispatch({ type: "helperExited" });
      }
    },
    configure: () => {
      sentHotkeys = hotkeys();
      return [
        sentHotkeys,
        { type: "microphone.configure", microphone: store.state.settings.microphone },
        { type: "permissions.check" },
        { type: "asr.prepare", download: false },
      ];
    },
    log,
  });
  let trayHasEntry = false;
  const history = createHistory({
    file: NodePath.join(userData, "history.json"),
    log,
    onChange: (change) => {
      liveHub()?.webContents.send(Channel.history, change);
      const hasEntry = history.entries().length > 0;
      if (hasEntry === trayHasEntry) return;
      trayHasEntry = hasEntry;
      refreshTray(store.state);
    },
  });
  // The expiry timer counts awake time only, so a window that ended during sleep ends on wake.
  powerMonitor.on("resume", history.expire);
  powerMonitor.on("resume", account.checkAfterWake);
  const refuseWhenLocked = createStartGuard(store);
  meetingsApp = createMeetingsApp({
    userData,
    store,
    send: (command) => helper.send(command),
    transformModel,
    hub: () => hub,
    showMeeting: (id, options) => showMeeting(id, options),
    refreshTray: () => refreshTray(store.state),
    assertNotRestarting,
    refuseWhenLocked,
    notepadWindow: {
      webPreferences: webPreferencesFor("notepad"),
      load: (window) => loadPage(window, "notepad"),
    },
    log,
  });
  const insights = createInsights({
    file: NodePath.join(userData, "insights.json"),
    log,
    onChange: (value) => {
      liveHub()?.webContents.send(Channel.insights, value);
    },
  });
  dictation = createDictation({
    store,
    send: helper.send,
    cleanup,
    transform: { model: transformModel, remember: (value) => transforms.remember(value) },
    onLevel: (level) => {
      if (!pill.isDestroyed()) pill.webContents.send(Channel.level, level);
    },
    log,
    onSessionDone: diagnostics.sessionDone,
    onDictated: insights.record,
    history,
    // Without the charset, readers decode the HTML as Latin-1, as in the helper's paste.
    copy: ({ text, html }) =>
      html === null
        ? clipboard.writeText(text)
        : clipboard.write([
            new ClipboardItem({ "text/plain": text, "text/html": `<meta charset="utf-8">${html}` }),
          ]),
    refuseWhenLocked,
  });
  transforms = createTransforms({
    store,
    send: helper.send,
    model: transformModel,
    log,
    copy: (text) => clipboard.writeText(text),
    onLastTransform: (value) => {
      liveHub()?.webContents.send(Channel.lastTransform, value);
    },
    refuseWhenLocked,
  });
  microphoneTest = createMicrophoneTest({
    store,
    send: helper.send,
    onLevel: (level) => {
      liveHub()?.webContents.send(Channel.level, level);
    },
  });

  installedApps = createInstalledApps({ send: helper.send });

  const runWhenIdle = whenIdle(store);
  const restoreAccount = () => {
    background("account: restore", account.restore());
  };
  const updates = createUpdates({
    whenIdle: runWhenIdle,
    loadEngine:
      store.state.updates.status.kind === "disabled"
        ? null
        : (): typeof ElectronUpdater.autoUpdater => require("electron-updater").autoUpdater,
    release,
    initial: store.state.updates,
    onChange: (value) => store.update((s) => ({ ...s, updates: value })),
    canRestart: () =>
      lifecycle === "running" &&
      activity(store.state) === "idle" &&
      store.state.settings.updateChannel === store.state.updates.channel,
    prepareRestart: async () => {
      lifecycle = "stopping";
      await settingsQueue.settled();
      stopPermissionPolling();
      try {
        await shutdown(true);
      } catch (error) {
        lifecycle = "failed";
        throw error;
      }
      lifecycle = "stopped";
    },
    onRestartFailure: () => {
      if (lifecycle === "running") return;
      dialog.showErrorBox(uiText("updateFailedTitle"), uiText("updateFailedReopening"));
      app.relaunch();
      app.quit();
    },
  });

  const hubVisible = () => liveHub()?.isVisible() ?? false;

  let permissionPoll: NodeJS.Timeout | null = null;
  let meetingSetupShown = false;
  function stopPermissionPolling() {
    if (permissionPoll) clearInterval(permissionPoll);
    permissionPoll = null;
  }
  function syncPermissionPolling() {
    const missing =
      !dictationGranted(store.state) || (meetingSetupShown && !systemAudioSettled(store.state));
    const wanted = lifecycle === "running" && hubVisible() && missing;
    if (wanted && !permissionPoll) {
      permissionPoll = setInterval(
        () => helper.send({ type: "permissions.check" }),
        PERMISSION_POLL_MS,
      );
    } else if (!wanted) {
      stopPermissionPolling();
    }
  }

  const showHub = () => openHub({ activate: true });

  function openHub({ activate }: { activate: boolean }): BrowserWindow {
    if (hub && !hub.isDestroyed()) {
      if (!activate) {
        if (!hub.isVisible()) hub.showInactive();
        return hub;
      }
      hub.show();
      hub.focus();
      return hub;
    }
    hub = new BrowserWindow({
      ...hubWindowSize(screen.getPrimaryDisplay().workArea, store.state.settings.zoomLevel),
      show: activate,
      title: "Voice",
      titleBarStyle: "hidden",
      trafficLightPosition: trafficLightPosition(store.state.settings.zoomLevel),
      backgroundColor: windowBackground.hub[nativeTheme.shouldUseDarkColors ? "dark" : "light"],
      webPreferences: {
        ...webPreferencesFor("hub"),
        zoomFactor: zoomFactor(store.state.settings.zoomLevel),
      },
    });
    // zoomFactor paints the first frame at the saved size. setZoomLevel only takes once a page has
    // committed, so a zoom pressed before the first load is reapplied here.
    const contents = hub.webContents;
    contents.on("did-finish-load", () => contents.setZoomLevel(store.state.settings.zoomLevel));
    hub.on("focus", () => {
      helper.send({ type: "permissions.check" });
      refreshLoginItem();
      background("account: refresh", account.refresh());
      history.expire();
      syncHotkeys();
    });
    hub.on("blur", syncHotkeys);
    hub.on("closed", syncHotkeys);
    hub.on("show", syncPermissionPolling);
    hub.on("hide", syncPermissionPolling);
    hub.on("minimize", syncPermissionPolling);
    hub.on("restore", syncPermissionPolling);
    hub.on("focus", syncPermissionPolling);
    hub.on("blur", syncPermissionPolling);
    hub.on("closed", () => {
      meetingSetupShown = false;
      syncPermissionPolling();
    });
    hub.on("hide", microphoneTest.stop);
    hub.on("minimize", microphoneTest.stop);
    hub.on("closed", microphoneTest.stop);
    // Not ready-to-show: a window covered by another app paints nothing.
    hub.webContents.once("did-finish-load", () =>
      whenSpeechModelSettles(store, ASR_PREPARING_AFTER_MS, () => runWhenIdle(restoreAccount)),
    );
    registerHubCommands(hub.webContents.ipc, hubCommandDeps);
    loadPage(hub, "hub");
    if (!activate) hub.showInactive();
    return hub;
  }

  function showMeeting(id: MeetingId, options: { activate: boolean }) {
    sendWhenLoaded(openHub(options).webContents, (contents) =>
      contents.send(Channel.openMeeting, { id, tab: "summary" }),
    );
  }

  function requestRestart() {
    sendWhenLoaded(showHub().webContents, (contents) => contents.send(Channel.requestRestart));
  }

  const syncDock = createDockSync({
    dock: app.dock,
    showInDock: () => store.state.settings.showInDock,
    wait: delay,
    afterChange: () => {
      if (hubVisible()) {
        showHub();
        app.focus({ steal: true });
      }
    },
    log,
  });

  // The store starts at notDetermined; until the helper answers, the tray has nothing to warn about.
  let permissionsReported = false;
  let trayAlert = false;
  let trayIcon = createTrayIcon();
  const tray = new Tray(trayIcon);
  tray.setToolTip("Voice");
  let trayMenu: Menu | null = null;
  function refreshTray(state: AppState) {
    const status: TrayStatus = permissionsReported ? trayStatus(state.permissions) : { kind: "ok" };
    const alert = status.kind !== "ok";
    if (alert !== trayAlert) {
      trayAlert = alert;
      trayIcon = createTrayIcon({ alert });
      tray.setImage(trayIcon);
    }
    trayMenu = Menu.buildFromTemplate(
      trayMenuTemplate(
        {
          status,
          update: state.updates.status.kind,
          hasTranscript: trayHasEntry,
          access: state.access,
          meeting: meetingsApp.trayItem(),
        },
        {
          allow: requestPermission,
          open: showHub,
          copyLastTranscript: () => {
            const [latest] = history.entries();
            if (!latest) return;
            clipboard
              .writeText(copyText(latest))
              .catch((error) => log(`tray: copy last transcript failed (${String(error)})`));
          },
          update: () => {
            if (state.updates.status.kind === "ready") {
              requestRestart();
            } else {
              showHub();
              background(
                "updates: tray action",
                state.updates.status.kind === "available" ? updates.download() : updates.check(),
              );
            }
          },
        },
      ),
    );
    tray.setContextMenu(trayMenu);
  }
  refreshTray(store.state);

  let pillHovered = false;
  let pillMouse = { clickable: false, forward: false };
  function syncPillMouse() {
    const forward = pillTakesClicks(pillSnapshot(store.state));
    if (!forward) pillHovered = false;
    const next = { clickable: forward && pillHovered, forward };
    if (isDeepStrictEqual(next, pillMouse) || pill.isDestroyed()) return;
    pillMouse = next;
    pill.setIgnoreMouseEvents(!next.clickable, { forward });
    // A click on a window that cannot be key makes macOS activate Voice through the Voice window,
    // raising it over the user's app. A focusable capsule takes the click itself.
    pill.setFocusable(next.clickable);
  }

  store.subscribe((state, previous) => {
    if (state.settings.uiLanguage !== previous.settings.uiLanguage) {
      setUiLocale(uiLocale(state.settings.uiLanguage, state.systemLanguages));
      setApplicationMenu();
      refreshTray(state);
    }
    publish({ hub, pill }, state, previous);
    syncPillMouse();
    if (state.meeting !== previous.meeting) meetingsApp.focusChanged(state, previous);
    if (state.settings !== previous.settings) meetingsApp.settingsChanged();
    if (state.session.phase === "starting" && previous.session.phase !== "starting") {
      positionPill(pill);
    }
    if (
      state.updates !== previous.updates ||
      state.permissions !== previous.permissions ||
      state.access !== previous.access
    )
      refreshTray(state);
    if (state.permissions !== previous.permissions) syncPermissionPolling();
    followSettings(cleanup, state, previous);
    followTransformSettings(transformModel, transforms, state, previous);
  });

  let restartRequested = false;
  function assertNotRestarting() {
    if (
      lifecycle !== "running" ||
      restartRequested ||
      store.state.updates.status.kind === "installing"
    )
      throw new Error(uiText("appRestarting"));
  }
  async function restartForUpdate(request: RestartRequest) {
    assertNotRestarting();
    restartRequested = true;
    try {
      await settingsQueue.settled();
      await history.settled();
      await acceptRestart(request, {
        meetings: () => meetingsApp.store.state().meetings,
        history: () => history.state(),
        assertRestartable: () => {
          void updates.assertRestartable();
        },
        copy: (entry) => clipboard.writeText(copyText(entry)),
        blockedByMeeting: meetingsApp.raiseRestartBlocked,
        restart: () => updates.restart(),
      });
    } finally {
      restartRequested = false;
    }
  }

  settingsQueue = createSettingsQueue({
    current: () => store.state.settings,
    save: async (next) => {
      try {
        await settingsFile.save(next);
      } catch (error) {
        log(`settings: save failed (${String(error)})`);
        throw new Error(uiText("settingSaveFailed"), { cause: error });
      }
    },
    applied: (next, previous) => {
      store.update((s) => ({ ...s, settings: next }));
      syncHotkeys();
      if (next.microphone?.uid !== previous.microphone?.uid)
        helper.send({ type: "microphone.configure", microphone: next.microphone });
      if (next.theme !== previous.theme) nativeTheme.themeSource = next.theme;
      if (next.showInDock !== previous.showInDock) void syncDock();
      const zoomHub = liveHub();
      if (next.zoomLevel !== previous.zoomLevel && zoomHub) applyZoom(zoomHub, next.zoomLevel);
    },
  });
  if (settingsFile.firstRun) void settingsQueue.persist().catch(() => {});

  async function updateSettings(change: (settings: Settings) => Settings) {
    assertNotRestarting();
    const next = await settingsQueue.run(change);
    if (next.updateChannel === store.state.settings.updateChannel)
      await updates.setChannel(next.updateChannel);
  }

  function requestPermission(kind: PermissionKind) {
    if (store.state.permissions[kind] === "unavailable") return;
    if (store.state.permissions[kind] === "denied") {
      // The system prompt never reappears once denied; the user has to flip it in Settings.
      log(`permissions: opening System Settings for ${kind}`);
      // A test instance must not take over the desktop; the log line is its proof.
      if (!testMode) {
        background("permissions: System Settings", shell.openExternal(PERMISSION_PANES[kind]));
      }
      return;
    }
    helper.send({ type: "permissions.request", kind });
  }

  const modelControls: Record<ModelId, { install(): void; uninstall(): Promise<void> }> = {
    asr: {
      install: () => helper.send({ type: "asr.prepare", download: true }),
      uninstall: async () => {
        void helper.send({ type: "asr.remove" });
      },
    },
    cleanup: {
      install: () => {
        background("cleanup: install", cleanup.install());
      },
      uninstall: () => cleanup.uninstall(),
    },
    transform: {
      install: () => {
        background("transform: install", transformModel.install());
      },
      uninstall: () => transformModel.uninstall(),
    },
  };

  function assertCanUninstall(model: Model) {
    if (lifecycle !== "running") throw new Error(uiText("appClosing"));
    const { state } = store.state.models[model.id];
    if (state === "loading") {
      throw new Error(uiText(UNINSTALL_WHILE_LOADING[model.id]));
    }
    if (model.busyDuring && activity(store.state) === model.busyDuring) {
      throw new Error(uiText(UNINSTALL_WHILE_BUSY[model.busyDuring]));
    }
  }

  // Each window's handlers live on its own webContents.ipc, which Electron consults only for that
  // window's invokes.
  const pillCommands: Commands<PillApi> = pill.webContents.ipc;
  pillCommands.handle(Channel.getPillSnapshot, () => pillSnapshot(store.state));
  pillCommands.handle(Channel.setPillClickable, (_event, clickable: unknown) => {
    pillHovered = clickable === true;
    syncPillMouse();
  });
  pillCommands.handle(Channel.openNotepad, () => meetingsApp.openNotepad());
  pillCommands.handle(Channel.allowPermission, (_event, kind: unknown) => {
    if (kind === "microphone") requestPermission(kind);
  });

  const hubCommandDeps: HubCommandDeps = {
    store,
    development,
    running: () => lifecycle === "running",
    assertNotRestarting,
    refuseWhenLocked,
    updates,
    restartForUpdate,
    updateSettings,
    requestPermission,
    downloadSpeakerModel: () => {
      void helper.send({ type: "meeting.models.download" });
    },
    watchMeetingPermissions: (watching) => {
      meetingSetupShown = watching;
      if (watching) helper.send({ type: "permissions.check" });
      syncPermissionPolling();
    },
    refreshLoginItem,
    microphoneTest,
    modelControls,
    assertCanUninstall,
    history,
    transforms,
    account,
    insights,
    installedApps,
    settingsQueue,
    meetings: meetingsApp.store,
    meetingRecorder: meetingsApp.recorder,
    voices: meetingsApp.voices,
    people: meetingsApp.people,
    openNotepad: meetingsApp.openNotepad,
    log,
  };

  handleCallbackUrl = (url) => {
    if (account.handleCallbackUrl(url) === "accepted") runWhenIdle(showHub);
  };
  // Voice's own lock hands over a second copy's command line, which carries the callback URL
  // when the browser launched that copy.
  app.on("second-instance", (_event, argv) => {
    const url = callbackUrlFromArgv(argv);
    if (url) handleCallbackUrl(url);
    else showHub();
  });
  app.on("activate", showHub);
  function setApplicationMenu() {
    Menu.setApplicationMenu(
      createApplicationMenu(
        (step) => {
          updateSettings((current) =>
            applyPatch(current, { zoomLevel: nextZoomLevel(current.zoomLevel, step) }),
          ).catch(() => {});
        },
        { development },
      ),
    );
  }
  setApplicationMenu();
  app.on("window-all-closed", () => {});

  // Electron quits without waiting on promises, so the first quit only starts the shutdown and
  // the quit that follows it passes.
  async function shutdown(forUpdate = false) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<"timeout">((resolve) => {
      timer = setTimeout(resolve, SHUTDOWN_TIMEOUT_MS, "timeout");
    });
    const transcript = Promise.race([whenTranscriptArrives(store), timeout]);
    transforms.dispose();
    meetingsApp.dispose();
    const stopped = Promise.allSettled([
      settingsQueue.settled(),
      insights.settled(),
      meetingsApp.settled(),
      transformModel.dispose(),
      transcript.then(() => history.settled()),
      transcript.then(() => helper.stop()),
      transcript.then(() => cleanup.dispose()),
    ]);
    const result = await Promise.race([stopped, timeout]);
    clearTimeout(timer);
    if (result === "timeout") {
      log(`quit: shutdown still running after ${SHUTDOWN_TIMEOUT_MS} ms`, {
        message: "shutdown overran",
        level: "warn",
        attributes: { "shutdown.timeout_ms": SHUTDOWN_TIMEOUT_MS },
      });
    }
    // Logs wait in a buffer, and Electron main never emits beforeExit to send them.
    await diagnostics.flush(DIAGNOSTICS_FLUSH_MS);
    if (!forUpdate) return;
    if (result === "timeout") {
      throw new Error(uiText("updateStillStopping"));
    }
    if (result.some((item) => item.status === "rejected")) {
      throw new Error(uiText("updateStopFailed"));
    }
  }
  app.on("before-quit", (event) => {
    if (lifecycle === "stopped") return;
    event.preventDefault();
    if (lifecycle === "stopping") return;
    lifecycle = "stopping";
    updates.dispose();
    account.dispose();
    stopPermissionPolling();
    shutdown()
      .catch((error: unknown) => log(`quit: shutdown failed (${String(error)})`))
      .finally(() => {
        lifecycle = "stopped";
        app.quit();
      });
  });

  showHub();
  // The most recently launched Voice opens the link, so Stable, Nightly and a development build
  // each take it back when they start.
  if (receivesCallbackUrls() && !app.setAsDefaultProtocolClient(VOICE_URL_SCHEME)) {
    log(`account: could not become the ${VOICE_URL_SCHEME} handler`);
  }
  updates.start();
  background("cleanup: load", cleanup.loadIfDownloaded());
  background("transform: refresh", transformModel.refresh());
  if (testMode) {
    Object.assign(globalThis, {
      voiceTest: {
        cleanup,
        transformModel,
        openUrl: (url: string) => app.emit("open-url", { preventDefault() {} }, url),
        clickMenuItem: (id: string) => {
          const item = Menu.getApplicationMenu()?.getMenuItemById(id);
          if (!item) throw new Error(`no menu item ${id}`);
          item.click();
        },
        trayIconPng: () => trayIcon.toPNG({ scaleFactor: 2 }).toString("base64"),
        trayItems: () =>
          trayMenu?.items.map(({ id, label, enabled, type }) => ({ id, label, enabled, type })),
        clickTrayItem: (id: string) => {
          const item = trayMenu?.getMenuItemById(id);
          if (!item) throw new Error(`no tray item ${id}`);
          item.click();
        },
        setTarget: (raw: unknown) => {
          const target = decodeTarget(raw);
          if (Option.isNone(target)) {
            throw new Error("setTarget takes null or { bundleId: string, host: string | null }");
          }
          helper.send({ type: "test.target", target: target.value });
        },
        setAsrDelay: (ms: number) => {
          if (!Number.isFinite(ms) || ms < 0) throw new Error("setAsrDelay takes a delay in ms");
          helper.send({ type: "test.asrDelay", ms });
        },
      },
    });
  }
}

const refused = development ? [] : refusedLaunchArguments(process.argv.slice(1));
if (refused.length > 0) {
  process.stderr.write(`[voice] refusing launch arguments ${refused.join(" ")}\n`);
  app.exit(1);
} else if (app.requestSingleInstanceLock()) {
  main().catch((error: unknown) => {
    console.error("[voice] startup failed", error);
    throw error;
  });
} else {
  app.exit(0);
}
