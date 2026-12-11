import { writeFile } from "node:fs/promises";

import { app, BrowserWindow, clipboard, dialog, shell } from "electron";

import {
  Channel,
  parseTranscriptVersion,
  type HubApi,
  type MeetingControls,
  type PermissionKind,
  type RestartRequest,
  type Settings,
  type SignInRequired,
} from "../shared/api.ts";
import { parseBundleIds } from "../shared/app-categories.ts";
import { copyText, parseHistoryRetention } from "../shared/history.ts";
import { uiLocale } from "../shared/i18n/locale.ts";
import { meetingMarkdown } from "../shared/meeting-markdown.ts";
import {
  parseFolderDraft,
  parseFolderId,
  parseMeetingId,
  parseMeetingsSettingsPatch,
  meetingToggle,
  renameSpeaker,
  retitle,
  titleText,
  type Meeting,
  type MeetingCommandResult,
  type MeetingId,
  type SpeakerId,
  type SpeakerName,
} from "../shared/meetings.ts";
import { models, type Model, type ModelId } from "../shared/models.ts";
import { parseAccountName, type createAccount } from "./account.ts";
import type { Log } from "./diagnostics-scrub.ts";
import type { History } from "./history.ts";
import type { InsightsStore } from "./insights.ts";
import type { InstalledApps } from "./installed-apps.ts";
import type { Commands } from "./ipc.ts";
import type { MeetingRecorder } from "./meeting-recorder.ts";
import { dismissBanner } from "./meeting-focus.ts";
import type { MeetingsStore } from "./meetings-store.ts";
import type { MicrophoneTest } from "./microphone-test.ts";
import { editAssignments, type SettingsQueue } from "./settings-queue.ts";
import { applyPatch, parseSettingsPatch } from "./settings.ts";
import { toSnapshot, type Store } from "./store.ts";
import type { Transforms } from "./transforms.ts";
import { uiText, type PlainMessageKey } from "./ui-text.ts";
import { parseRestartRequest, type createUpdates } from "./updates.ts";

const LOGIN_ITEMS_PANE = "x-apple.systempreferences:com.apple.LoginItems-Settings.extension";

const isPermissionKind = (kind: unknown): kind is PermissionKind =>
  kind === "microphone" || kind === "accessibility" || kind === "systemAudio";

export type HubCommandDeps = {
  store: Store;
  development: boolean;
  running: () => boolean;
  assertNotRestarting: () => void;
  refuseWhenLocked: () => boolean;
  updates: Pick<ReturnType<typeof createUpdates>, "check" | "download" | "releaseUrl">;
  restartForUpdate: (request: RestartRequest) => Promise<void>;
  updateSettings: (change: (settings: Settings) => Settings) => Promise<void>;
  requestPermission: (kind: PermissionKind) => void;
  downloadSpeakerModel: () => void;
  watchMeetingPermissions: (watching: boolean) => void;
  refreshLoginItem: () => void;
  microphoneTest: Pick<MicrophoneTest, "start" | "stop">;
  modelControls: Record<ModelId, { install(): void; uninstall(): Promise<void> }>;
  assertCanUninstall: (model: Model) => void;
  history: History;
  transforms: Pick<Transforms, "lastTransform" | "copyLastTransform">;
  account: ReturnType<typeof createAccount>;
  insights: InsightsStore;
  installedApps: InstalledApps;
  settingsQueue: SettingsQueue;
  meetings: MeetingsStore;
  meetingRecorder: MeetingRecorder;
  openNotepad: () => void;
  log: Log;
};

const gone = (): MeetingCommandResult => ({ kind: "refused", message: uiText("meetingGone") });
const signInRequired: SignInRequired = { kind: "signInRequired" };
// Characters Finder or the save panel refuse in a file name.
const UNSAFE_FILE_NAME = /[/\\:*?"<>|]/g;

export function registerHubCommands(hubCommands: Commands<HubApi>, deps: HubCommandDeps) {
  const { store, updates, history, account, insights, installedApps, transforms, log } = deps;
  hubCommands.handle(Channel.getSnapshot, () => toSnapshot(store.state));
  hubCommands.handle(Channel.checkForUpdates, () => updates.check());
  hubCommands.handle(Channel.downloadUpdate, () => updates.download());
  hubCommands.handle(Channel.restartForUpdate, async (_event, value: unknown) => {
    const request = parseRestartRequest(value);
    if (request) await deps.restartForUpdate(request);
  });
  hubCommands.handle(Channel.openRelease, () => {
    const url = updates.releaseUrl();
    if (url) void shell.openExternal(url);
  });
  hubCommands.handle(Channel.updateSettings, (_event, raw) => {
    const patch = parseSettingsPatch(raw);
    return deps.updateSettings((previous) => applyPatch(previous, patch));
  });
  hubCommands.handle(Channel.requestPermission, (_event, kind) => {
    if (isPermissionKind(kind)) deps.requestPermission(kind);
  });
  hubCommands.handle(Channel.downloadSpeakerModel, () => deps.downloadSpeakerModel());
  hubCommands.handle(Channel.watchMeetingPermissions, (_event, watching: unknown) => {
    if (typeof watching === "boolean") deps.watchMeetingPermissions(watching);
  });
  hubCommands.handle(Channel.setOpenAtLogin, (_event, on: unknown) => {
    if (deps.development) return;
    const openAtLogin = on === true;
    // Registering again does not approve the item. Only the user can, in Login Items.
    if (openAtLogin && store.state.loginItem === "needsApproval") {
      void shell.openExternal(LOGIN_ITEMS_PANE);
      return;
    }
    app.setLoginItemSettings({ openAtLogin });
    deps.refreshLoginItem();
  });
  hubCommands.handle(Channel.startMicrophoneTest, () => {
    if (store.state.access === "locked") return signInRequired;
    if (deps.running()) deps.microphoneTest.start();
  });
  hubCommands.handle(Channel.stopMicrophoneTest, () => deps.microphoneTest.stop());
  hubCommands.handle(Channel.installModel, (_event, id: unknown) => {
    const model = models.find((candidate) => candidate.id === id);
    if (model && deps.running()) deps.modelControls[model.id].install();
  });
  hubCommands.handle(Channel.uninstallModel, (_event, id: unknown) => {
    const model = models.find((candidate) => candidate.id === id);
    if (!model) return;
    deps.assertCanUninstall(model);
    return deps.modelControls[model.id].uninstall();
  });
  hubCommands.handle(Channel.getHistory, () => history.loaded().then(history.state));
  hubCommands.handle(Channel.copyHistoryEntry, (_event, id: unknown, value: unknown) => {
    const version = parseTranscriptVersion(value);
    if (typeof id !== "string" || version === null) return;
    const entry = history.entries().find((candidate) => candidate.id === id);
    if (!entry) throw new Error(uiText("historyEntryGone"));
    return clipboard.writeText(version === "raw" ? entry.raw : copyText(entry));
  });
  hubCommands.handle(Channel.getLastTransform, () => transforms.lastTransform());
  hubCommands.handle(Channel.copyLastTransform, (_event, which: unknown) => {
    if (which !== "before" && which !== "after") return;
    return transforms.copyLastTransform(which);
  });
  hubCommands.handle(Channel.deleteHistoryEntry, async (_event, id: unknown) => {
    if (typeof id !== "string") return;
    try {
      await history.remove(id);
    } catch (error) {
      log(`history: delete failed (${String(error)})`);
      throw new Error(uiText("historySavedDeleteFailed"), { cause: error });
    }
  });
  hubCommands.handle(Channel.clearHistory, async () => {
    try {
      await history.clear();
    } catch (error) {
      log(`history: clear failed (${String(error)})`);
      throw new Error(uiText("historyClearFailed"), { cause: error });
    }
  });
  hubCommands.handle(Channel.setHistoryRetention, async (_event, value: unknown) => {
    const retention = parseHistoryRetention(value);
    if (retention === null) return;
    deps.assertNotRestarting();
    try {
      await history.setRetention(retention);
    } catch (error) {
      log(`history: retention change failed (${String(error)})`);
      throw new Error(uiText("historyRetentionFailed"), { cause: error });
    }
  });
  hubCommands.handle(Channel.signIn, () => {
    deps.assertNotRestarting();
    return account.signIn();
  });
  hubCommands.handle(Channel.submitSignInCode, (_event, code: unknown) =>
    account.submitSignInCode(typeof code === "string" ? code : ""),
  );
  hubCommands.handle(Channel.cancelSignIn, () => account.cancelSignIn());
  hubCommands.handle(Channel.signOut, () => account.signOut());
  hubCommands.handle(Channel.dismissAccountError, () => account.dismissError());
  hubCommands.handle(Channel.updateAccountName, (_event, name: unknown) =>
    account.updateName(parseAccountName(name)),
  );
  hubCommands.handle(Channel.requestAccountDeletion, () => account.requestDeletion());
  hubCommands.handle(Channel.confirmAccountDeletion, () => account.confirmDeletion());
  hubCommands.handle(Channel.cancelAccountDeletion, () => account.cancelDeletion());
  hubCommands.handle(Channel.retryAccountDeletion, () => account.retryDeletion());
  hubCommands.handle(Channel.getInsights, () => insights.get());
  hubCommands.handle(Channel.getInstalledApps, () => installedApps.list());
  hubCommands.handle(Channel.getAppIcons, (_event, raw: unknown) =>
    installedApps.icons(parseBundleIds(raw)),
  );
  hubCommands.handle(Channel.editAssignments, async (_event, raw: unknown) => {
    deps.assertNotRestarting();
    await editAssignments(deps.settingsQueue, raw);
  });
  registerMeetingCommands(hubCommands, deps);
  hubCommands.handle(Channel.clearInsights, async () => {
    try {
      await insights.clear();
    } catch (error) {
      log(`insights: clear failed (${String(error)})`);
      throw new Error(uiText("insightsClearFailed"), { cause: error });
    }
  });
}

const savingFor =
  (log: Log) =>
  async <T>(what: string, failure: PlainMessageKey, work: () => Promise<T>): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      log(`meetings: ${what} failed (${String(error)})`);
      throw new Error(uiText(failure), { cause: error });
    }
  };

const withMeeting =
  (command: (id: MeetingId) => Promise<MeetingCommandResult>) =>
  (_event: unknown, raw: unknown) => {
    const id = parseMeetingId(raw);
    return id ? command(id) : gone();
  };

type MeetingControlDeps = Pick<HubCommandDeps, "store" | "meetings" | "meetingRecorder" | "log">;

export function registerMeetingControls(
  commands: Commands<MeetingControls>,
  { store, meetings, meetingRecorder: recorder, log }: MeetingControlDeps,
) {
  const saving = savingFor(log);
  commands.handle(Channel.getMeeting, async (_event, raw: unknown) => {
    const id = parseMeetingId(raw);
    const meeting = id && meetings.get(id);
    if (!id || !meeting) return null;
    return { meeting, transcript: await meetings.transcript(id) };
  });
  commands.handle(Channel.updateMeetingNotes, async (_event, raw: unknown, notes: unknown) => {
    const id = parseMeetingId(raw);
    if (!id || typeof notes !== "string") return;
    await saving("notes", "meetingNotesSaveFailed", () =>
      meetings.update(id, (meeting) => (meeting.notes === notes ? meeting : { ...meeting, notes })),
    );
  });
  commands.handle(Channel.pauseMeeting, withMeeting(recorder.pause));
  commands.handle(Channel.resumeMeeting, (event, raw: unknown) =>
    store.state.access === "locked" ? signInRequired : withMeeting(recorder.resume)(event, raw),
  );
  commands.handle(Channel.stopMeeting, withMeeting(recorder.stop));
  commands.handle(Channel.keepMeeting, withMeeting(recorder.keep));
  commands.handle(Channel.discardMeeting, withMeeting(recorder.discard));
}

// Only a suggested or automatic name moves, so a stale click never wipes a name the user typed.
const confirmName = (naming: SpeakerName): SpeakerName =>
  naming.kind === "suggested" || naming.kind === "auto"
    ? { kind: "confirmed", name: naming.name, personId: naming.personId }
    : naming;

const dropName = (naming: SpeakerName): SpeakerName =>
  naming.kind === "suggested" || naming.kind === "auto" ? { kind: "unnamed" } : naming;

/** The same meeting when the naming does not change, so the store skips the write. */
function renaming(
  meeting: Meeting,
  id: SpeakerId,
  change: (naming: SpeakerName) => SpeakerName,
): Meeting {
  const speaker = meeting.speakers.find((candidate) => candidate.id === id);
  if (!speaker) return meeting;
  const naming = change(speaker.naming);
  if (naming === speaker.naming) return meeting;
  return {
    ...meeting,
    speakers: meeting.speakers.map((other) => (other === speaker ? { ...other, naming } : other)),
  };
}

function registerMeetingCommands(hubCommands: Commands<HubApi>, deps: HubCommandDeps) {
  const { meetings, meetingRecorder: recorder, log } = deps;
  const saving = savingFor(log);
  registerMeetingControls(hubCommands, deps);
  async function markdownOf(id: MeetingId) {
    const meeting = meetings.get(id);
    if (!meeting) throw new Error(uiText("meetingGone"));
    const { settings, systemLanguages } = deps.store.state;
    const locale = uiLocale(settings.uiLanguage, systemLanguages);
    return {
      meeting,
      locale,
      markdown: meetingMarkdown(meeting, await meetings.transcript(id), { locale }),
    };
  }

  hubCommands.handle(Channel.getMeetings, () => meetings.loaded().then(meetings.state));
  hubCommands.handle(Channel.renameMeeting, async (_event, raw: unknown, title: unknown) => {
    const id = parseMeetingId(raw);
    if (!id || typeof title !== "string") return;
    await saving("rename", "meetingRenameFailed", () =>
      meetings.update(id, (meeting) => {
        const { folders, settings } = meetings.state();
        return retitle(meeting, title, folders, settings);
      }),
    );
  });
  hubCommands.handle(
    Channel.renameMeetingSpeaker,
    async (_event, raw: unknown, speakerId: unknown, name: unknown) => {
      const id = parseMeetingId(raw);
      if (!id || typeof speakerId !== "string" || typeof name !== "string") return;
      await saving("speaker rename", "meetingSpeakerRenameFailed", () =>
        meetings.update(id, (meeting) => renameSpeaker(meeting, speakerId as SpeakerId, name)),
      );
    },
  );
  const changeNaming =
    (change: (naming: SpeakerName) => SpeakerName) =>
    async (_event: unknown, raw: unknown, speakerId: unknown) => {
      const id = parseMeetingId(raw);
      if (!id || typeof speakerId !== "string") return;
      await saving("speaker naming", "meetingSpeakerNameSaveFailed", () =>
        meetings.update(id, (meeting) => renaming(meeting, speakerId as SpeakerId, change)),
      );
    };
  hubCommands.handle(Channel.confirmSpeaker, changeNaming(confirmName));
  hubCommands.handle(Channel.rejectSpeakerSuggestion, changeNaming(dropName));
  hubCommands.handle(Channel.deleteMeeting, async (_event, raw: unknown) => {
    const id = parseMeetingId(raw);
    if (!id) return;
    await saving("delete", "meetingDeleteFailed", () => recorder.remove(id));
  });
  hubCommands.handle(Channel.createFolder, async (_event, raw: unknown) => {
    const draft = parseFolderDraft(raw);
    if (!draft) throw new Error(uiText("folderNameRequired"));
    return saving("folder create", "folderCreateFailed", () => meetings.createFolder(draft));
  });
  hubCommands.handle(Channel.updateFolder, async (_event, raw: unknown, rawDraft: unknown) => {
    const id = parseFolderId(raw);
    const draft = parseFolderDraft(rawDraft);
    if (!id || !draft) return;
    await saving("folder update", "folderChangeFailed", () => meetings.updateFolder(id, draft));
  });
  hubCommands.handle(Channel.deleteFolder, async (_event, raw: unknown) => {
    const id = parseFolderId(raw);
    if (!id) return;
    await saving("folder delete", "folderDeleteFailed", () => meetings.removeFolder(id));
  });
  hubCommands.handle(
    Channel.setMeetingInFolder,
    async (_event, rawMeeting: unknown, rawFolder: unknown, inFolder: unknown) => {
      const meetingId = parseMeetingId(rawMeeting);
      const folderId = parseFolderId(rawFolder);
      if (!meetingId || !folderId || typeof inFolder !== "boolean") return;
      await saving("folder assign", "meetingFoldersChangeFailed", () =>
        meetings.setInFolder(meetingId, folderId, inFolder),
      );
    },
  );
  hubCommands.handle(Channel.searchMeetings, (_event, query: unknown) =>
    typeof query === "string" ? meetings.search(query) : [],
  );
  hubCommands.handle(Channel.updateMeetingsSettings, async (_event, raw: unknown) => {
    const patch = parseMeetingsSettingsPatch(raw);
    await saving("settings", "meetingSettingsSaveFailed", () => meetings.updateSettings(patch));
  });
  hubCommands.handle(Channel.copyMeetingMarkdown, async (_event, raw: unknown) => {
    const id = parseMeetingId(raw);
    if (!id) return;
    await clipboard.writeText((await markdownOf(id)).markdown);
  });
  hubCommands.handle(Channel.exportMeetingMarkdown, async (event, raw: unknown) => {
    const id = parseMeetingId(raw);
    if (!id) return "cancelled";
    const { meeting, locale, markdown } = await markdownOf(id);
    const window = BrowserWindow.fromWebContents(event.sender);
    const options = {
      defaultPath: `${titleText(meeting, locale).replace(UNSAFE_FILE_NAME, "-")}.md`,
      filters: [{ name: "Markdown", extensions: ["md"] }],
    };
    const { canceled, filePath } = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options);
    if (canceled || !filePath) return "cancelled";
    await saving("export", "meetingExportFailed", () => writeFile(filePath, markdown));
    return "saved";
  });
  hubCommands.handle(Channel.retryMeetingTranscript, withMeeting(recorder.retryFinalPass));
  hubCommands.handle(Channel.deleteMeetingAudio, withMeeting(recorder.deleteAudio));
  hubCommands.handle(Channel.startMeeting, () => {
    deps.assertNotRestarting();
    if (deps.store.state.access === "locked") return signInRequired;
    return recorder.start();
  });
  hubCommands.handle(Channel.toggleMeeting, () => {
    deps.assertNotRestarting();
    const starts = meetingToggle(meetings.state().meetings).kind === "start";
    if (starts && deps.refuseWhenLocked()) {
      deps.log("meetings: hub shortcut start refused, sign-in required");
      return signInRequired;
    }
    return recorder.toggle();
  });
  hubCommands.handle(Channel.generateMeetingSummary, withMeeting(recorder.generateSummary));
  hubCommands.handle(Channel.openNotepad, () => deps.openNotepad());
  hubCommands.handle(Channel.dismissMeetingNotice, (_event, key: unknown) => {
    if (typeof key !== "number") return;
    deps.store.update((s) => ({ ...s, meeting: dismissBanner(s.meeting, key) }));
  });
}
