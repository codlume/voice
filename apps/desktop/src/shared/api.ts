import type { BundleId } from "./app-categories.ts";
import type { Microphone } from "./microphone.ts";
import type { DictationLanguage } from "./dictation-language.ts";
import type { UiText } from "./i18n/catalog.ts";
import { uiLocale, type UiLanguageSetting } from "./i18n/locale.ts";
import type { ModelId } from "./models.ts";
import type { DictionaryEntry } from "./dictionary.ts";
import type { HistoryChange, HistoryRetention, HistoryState } from "./history.ts";
import type { Insights } from "./insights.ts";
import {
  DEFAULT_MEETING_SHORTCUT,
  type Folder,
  type FolderDraft,
  type FolderId,
  type MeetingCommandResult,
  type MeetingDetail,
  type MeetingId,
  type MeetingSearchHit,
  type MeetingsChange,
  type MeetingsSettingsPatch,
  type MeetingsState,
  type MeetingBanner,
  type MeetingTranscriptChange,
  type MeetingPartial,
  type NotepadState,
  type OpenMeetingRequest,
  type PersonId,
  type PillMeeting,
  type SpeakerId,
} from "./meetings.ts";
import type { SettingsPatch } from "./settings-patch.ts";
import type { Snippet } from "./snippets.ts";
import {
  DEFAULT_TRANSFORMS,
  type LastTransform,
  type Shortcut,
  type TransformSettings,
} from "./transforms.ts";
import {
  DEFAULT_STYLES,
  type Assignment,
  type AssignmentEdit,
  type CategoryStyles,
} from "./style.ts";

export type PermissionKind = "microphone" | "accessibility" | "systemAudio" | "calendar";
export type PermissionState = "granted" | "denied" | "notDetermined";
/** System Audio Recording is unavailable below macOS 14.4, where meetings record the mic only. */
export type SystemAudioPermission = PermissionState | "unavailable";
/**
 * Full access to the user's calendars, which names meeting speakers from the event's guests. It is
 * unavailable when a device-management profile or Screen Time restricts calendar access.
 */
export type CalendarPermission = PermissionState | "unavailable";
export type Permissions = {
  microphone: PermissionState;
  accessibility: PermissionState;
  systemAudio: SystemAudioPermission;
  calendar: CalendarPermission;
};
/**
 * The on-device models that tell the voices on system audio apart. They download only when the
 * user asks; without them a meeting's other side stays one voice. Unavailable before macOS 15.
 */
export type SpeakerModelState = "missing" | "downloading" | "ready" | "failed" | "unavailable";

export const hotkeys = ["fn", "rightOption", "rightCommand"] as const;
export type Hotkey = (typeof hotkeys)[number];
export const UPDATE_CHANNELS = ["stable", "nightly"] as const;
export type UpdateChannel = (typeof UPDATE_CHANNELS)[number];
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const MIN_PAGE_ANIMATION_MS = 0;
export const MAX_PAGE_ANIMATION_MS = 400;
export const PAGE_ANIMATION_STEP_MS = 25;
export const MIN_LOWER_AUDIO_PERCENT = 10;
export const MAX_LOWER_AUDIO_PERCENT = 100;
export const LOWER_AUDIO_STEP_PERCENT = 10;
export const CONSENTS = ["on", "off"] as const;
export type DiagnosticsConsent = (typeof CONSENTS)[number];
// "unavailable" is a development build, which never registers a login item.
export type LoginItem = "on" | "off" | "needsApproval" | "unavailable";
export const DIAGNOSTICS_ARGUMENT = "--voice-diagnostics";

export type ReleaseNotes = {
  releases: readonly { version: string; items: readonly string[] }[];
  more: boolean;
};

export type UpdateStatus =
  | { kind: "disabled"; reason: UiText }
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "current" }
  | { kind: "available"; version: string; notes: ReleaseNotes }
  | { kind: "downloading"; version: string; notes: ReleaseNotes; percent: number }
  | { kind: "ready"; version: string; notes: ReleaseNotes }
  | { kind: "installing"; version: string }
  | { kind: "failed"; message: UiText };

export type PendingUpdate = Extract<UpdateStatus, { kind: "available" | "downloading" | "ready" }>;

export function pendingUpdate(status: UpdateStatus): PendingUpdate | null {
  return status.kind === "available" || status.kind === "downloading" || status.kind === "ready"
    ? status
    : null;
}

export type UpdatesSnapshot = {
  version: string;
  installedChannel: UpdateChannel;
  channel: UpdateChannel;
  status: UpdateStatus;
};

/**
 * The URL scheme the browser uses to hand a sign-in back to Voice (RFC 8252 section 7.1).
 * Fixed reverse-DNS, not derived from the app id, because the project does not own voice.app.
 */
export const VOICE_URL_SCHEME = "com.codlume.voice";

/**
 * The account is the signed-in credential ("auth session"), never a dictation session.
 * `unavailable` is a build with no API URL for its channel, like the `disabled` update status.
 */
export type AccountState =
  | { kind: "unavailable"; reason: UiText }
  | { kind: "restoring" }
  | { kind: "signedOut" }
  | { kind: "signingIn"; purpose: "signIn" | "deleteAccount"; phase: "browser" | "finishing" }
  | ({ kind: "signedIn"; deletion?: AccountDeletion; notice?: UiText } & AccountIdentity)
  | { kind: "error"; reason: AccountFailure; message: UiText };

/** Why the account is in `error`. The sign-in gate picks its screen from it. */
export type AccountFailure = "browser" | "offline" | "rejected" | "sessionEnded";

/** Whether a dictation, transform, meeting or microphone test may start. Running work ignores it. */
export type Access = "open" | "locked";

export type SignInRequired = { kind: "signInRequired" };

export type AccountIdentity = {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  image?: string;
};

export type AccountName = Pick<AccountIdentity, "firstName" | "lastName">;

export const fullName = ({ firstName, lastName }: AccountName) =>
  [firstName, lastName].filter(Boolean).join(" ");

export const ACCOUNT_NAME_MAX_LENGTH = 100;

export type AccountDeletion =
  | { kind: "confirming" }
  | { kind: "deleting" }
  | { kind: "reauthRequired" | "reauthFailed"; message: UiText }
  | { kind: "revoking" }
  | { kind: "revocationFailed"; message: UiText }
  | { kind: "failed"; message: UiText };

export type InsertMethod = "accessibility" | "paste" | "none";
/**
 * Why nothing was inserted. `unconfirmed` is the one reason that does not say the text stayed out
 * of the app: the helper's write got no answer in time, and the app can still apply it.
 */
export type InsertFailure =
  | "focusChanged"
  | "noFocusedField"
  | "secureInput"
  | "selectionChanged"
  | "unconfirmed"
  | "failed";

type Inserted = { kind: "inserted"; method: Exclude<InsertMethod, "none"> };
type NotInserted = { kind: "notInserted"; reason: InsertFailure };
/** Who decided a dictation was not inserted: the helper's refusal, the insert watchdog, or a helper exit. */
export type NotInsertedSource = "helper" | "timeout" | "helperExited";

export type Outcome =
  | Inserted
  | (NotInserted & { copied: boolean; source: NotInsertedSource })
  | { kind: "empty" }
  | { kind: "tooShort" }
  /** Capture could not start because macOS refused the microphone. The Flow Bar offers the fix. */
  | { kind: "permissionMissing"; permission: "microphone" }
  | { kind: "failed"; message: UiText };

export type SelectionFailure =
  | "noSelection"
  | "secureInput"
  | "noFocusedField"
  | "keysHeld"
  | "failed";

// Fixed sentences only, so neither the selection nor model output can reach the pill.
export type TransformOutcome =
  | Inserted
  | NotInserted
  | { kind: Exclude<SelectionFailure, "failed"> | "cancelled" }
  | { kind: "tooLong"; maxWords: number }
  | { kind: "modelUnavailable"; state: "missing" | "failed" }
  | { kind: "modelUnavailable"; state: "downloading"; progress?: number }
  | { kind: "failed"; message: UiText };

export type PillState =
  | { kind: "idle" }
  | { kind: "listening" }
  | { kind: "processing"; overdue: boolean }
  | { kind: "done"; outcome: Outcome }
  | { kind: "transforming"; loading: boolean }
  | { kind: "transformDone"; outcome: TransformOutcome }
  | SignInRequired;

export type ModelStatus =
  | { state: "missing" }
  | { state: "downloading"; progress?: number }
  /** `preparing` once a load runs long enough to be a first-time compile for this Mac. */
  | { state: "loading"; preparing?: true }
  | { state: "ready" }
  | { state: "installed" }
  | { state: "failed"; message: UiText };

export type { Microphone } from "./microphone.ts";
export type MicrophoneCatalog =
  | { kind: "loading" }
  | { kind: "ready"; devices: readonly Microphone[]; defaultUid: string | null }
  | { kind: "unavailable"; message: UiText };

export type MicrophoneTest =
  | { kind: "off" }
  | { kind: "starting" }
  // The helper restarts a test when its device changes. Each restart is a new episode, so the
  // renderer can reset what it heard.
  | { kind: "listening"; episode: number }
  | { kind: "failed"; message: UiText };

export type Settings = {
  microphone: Microphone | null;
  hotkey: Hotkey;
  /** Tap once to start, tap again to stop. Never equal to `hotkey`. */
  toggleHotkey: Hotkey | null;
  lowerAudioWhileDictating: boolean;
  /** How much the outputs drop while dictating; 100 mutes. Kept while lowering is off. */
  lowerAudioByPercent: number;
  copyToClipboard: boolean;
  showInDock: boolean;
  alwaysShowPill: boolean;
  dictationLanguage: DictationLanguage;
  uiLanguage: UiLanguageSetting;
  updateChannel: UpdateChannel;
  theme: Theme;
  pageAnimationMs: number;
  cleanup: {
    enabled: boolean;
    styles: CategoryStyles;
    assignments: readonly Assignment[];
  };
  diagnostics: DiagnosticsConsent;
  snippets: readonly Snippet[];
  dictionary: readonly DictionaryEntry[];
  /** Chromium zoom level of the Voice window. The Flow Bar never zooms. */
  zoomLevel: number;
  transforms: TransformSettings;
  /** Starts a meeting, or stops the one recording. Never one a transform uses. */
  meetingShortcut: Shortcut | null;
};

export const DEFAULT_SETTINGS: Settings = {
  microphone: null,
  hotkey: "fn",
  toggleHotkey: null,
  lowerAudioWhileDictating: false,
  lowerAudioByPercent: 70,
  copyToClipboard: false,
  showInDock: true,
  alwaysShowPill: true,
  dictationLanguage: "auto",
  uiLanguage: "system",
  updateChannel: "stable",
  theme: "system",
  pageAnimationMs: 200,
  cleanup: { enabled: true, styles: DEFAULT_STYLES, assignments: [] },
  diagnostics: "off",
  snippets: [],
  dictionary: [],
  zoomLevel: 0,
  transforms: DEFAULT_TRANSFORMS,
  meetingShortcut: DEFAULT_MEETING_SHORTCUT,
};

export type { SettingsPatch } from "./settings-patch.ts";

export type OptionCharacters = Readonly<Record<number, string>>;

export type Snapshot = {
  microphones: MicrophoneCatalog;
  microphoneTest: MicrophoneTest;
  optionCharacters: OptionCharacters;
  updates: UpdatesSnapshot;
  session: PillState;
  permissions: Permissions;
  loginItem: LoginItem;
  models: Record<ModelId, ModelStatus>;
  speakerModel: SpeakerModelState;
  settings: Settings;
  /** The system's preferred languages at launch, most preferred first. */
  systemLanguages: readonly string[];
  account: AccountState;
  access: Access;
  /** Whether this build locks Voice without a sign-in. Fixed for the app's lifetime. */
  signInGate: boolean;
  meetingNotices: readonly MeetingBanner[];
  restartNotice: MeetingBanner | null;
};

/** A snapshot pushed to the hub. It carries settings only when they changed, since the dictionary
 * can make them hundreds of KiB. The hub starts from a full `getSnapshot`. */
export type SnapshotUpdate = Omit<Snapshot, "settings"> & { settings?: Settings };

export const applySnapshotUpdate = (
  current: Snapshot | null,
  { settings, ...update }: SnapshotUpdate,
): Snapshot | null => {
  const next = settings ?? current?.settings;
  return next ? { ...update, settings: next } : current;
};

export type PillSnapshot = Pick<Snapshot, "session"> &
  Pick<Settings, "alwaysShowPill"> & { meeting: PillMeeting | null };

export type HtmlLang = { lang: string };

export function toPillSnapshot(
  { session, settings, systemLanguages }: Snapshot,
  meeting: PillMeeting | null,
): PillSnapshot & HtmlLang {
  return {
    session,
    alwaysShowPill: settings.alwaysShowPill,
    meeting,
    lang: uiLocale(settings.uiLanguage, systemLanguages),
  };
}

export type NotepadSnapshot = NotepadState & HtmlLang & { notesLang: string };

export function toNotepadSnapshot(
  { settings, systemLanguages }: Pick<Snapshot, "settings" | "systemLanguages">,
  state: NotepadState,
): NotepadSnapshot {
  const lang = uiLocale(settings.uiLanguage, systemLanguages);
  const notesLang = settings.dictationLanguage === "auto" ? lang : settings.dictationLanguage;
  return { ...state, lang, notesLang };
}

/** Dictation and transforms own the Flow Bar while they run; a meeting shows between them. */
export const showsMeeting = (
  snapshot: PillSnapshot,
): snapshot is PillSnapshot & { meeting: PillMeeting } =>
  snapshot.session.kind === "idle" && snapshot.meeting !== null;

/** The looks with something to click: a meeting, or the fix for a missing permission. */
export const pillTakesClicks = (snapshot: PillSnapshot) =>
  showsMeeting(snapshot) ||
  (snapshot.session.kind === "done" && snapshot.session.outcome.kind === "permissionMissing");

export type RestartChoice = "restart" | "copyTranscriptAndRestart";
/**
 * `latest` is the id of the newest history entry the user saw when they chose, so main can refuse
 * if a newer transcript arrived.
 */
export type RestartRequest = { choice: RestartChoice; latest: string | null };

export type TranscriptVersion = "text" | "raw";

export const parseTranscriptVersion = (value: unknown): TranscriptVersion | null =>
  value === "text" || value === "raw" ? value : null;

type WindowApi = {
  diagnosticsStartedAtLaunch: boolean;
  onLevel(listener: (level: number) => void): () => void;
};

export type PillApi = WindowApi & {
  getPillSnapshot(): Promise<PillSnapshot & HtmlLang>;
  onPillSnapshot(listener: (snapshot: PillSnapshot & HtmlLang) => void): () => void;
  /**
   * The Flow Bar lets clicks through to the app under it. While it shows a meeting or a missing
   * permission, the pointer over the capsule makes it take clicks, and leaving gives them back.
   */
  setPillClickable(clickable: boolean): Promise<void>;
  openNotepad(): Promise<void>;
  /** Shows the system prompt, or the System Settings pane once the user has said no. */
  allowPermission(kind: "microphone"): Promise<void>;
};

/** An app found in the standard application folders. `browser` marks the apps the helper reads a page host from. */
export type InstalledApp = { bundleId: BundleId; name: string; browser: boolean };

/** PNG data URLs by bundle id. */
export type AppIcons = Partial<Record<BundleId, string>>;

/** What the renderer may know about a remembered person: never their voiceprints. */
export type KnownPerson = {
  id: PersonId;
  name: string;
  aliases: readonly string[];
  voice: { consentedAt: number; samples: number } | null;
};

export type HubApi = WindowApi & {
  checkForUpdates(): Promise<void>;
  downloadUpdate(): Promise<void>;
  restartForUpdate(request: RestartRequest): Promise<void>;
  /** The tray asks the hub to confirm a restart. A request made before anyone listens is kept. */
  onRestartRequest(listener: () => void): () => void;
  openRelease(): Promise<void>;
  getSnapshot(): Promise<Snapshot>;
  onSnapshot(listener: (update: SnapshotUpdate) => void): () => void;
  updateSettings(patch: SettingsPatch): Promise<void>;
  requestPermission(kind: PermissionKind): Promise<void>;
  downloadSpeakerModel(): Promise<void>;
  /** True while Set up Meetings shows, so main keeps checking System Audio Recording. */
  watchMeetingPermissions(watching: boolean): Promise<void>;
  setOpenAtLogin(on: boolean): Promise<void>;
  startMicrophoneTest(): Promise<SignInRequired | undefined>;
  stopMicrophoneTest(): Promise<void>;
  installModel(id: ModelId): Promise<void>;
  uninstallModel(id: ModelId): Promise<void>;
  getHistory(): Promise<HistoryState>;
  /** Fires after every change to the history with what changed; `applyHistoryChange` folds it in. */
  onHistory(listener: (change: HistoryChange) => void): () => void;
  copyHistoryEntry(id: string, version: TranscriptVersion): Promise<void>;
  deleteHistoryEntry(id: string): Promise<void>;
  clearHistory(): Promise<void>;
  /** Rejects with a message for the user when the file could not be written or deleted. */
  setHistoryRetention(retention: HistoryRetention): Promise<void>;
  /** Opens the system browser on the API. Resolves once the browser is open, not once signed in. */
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  /** The code the landing page shows, for a build that cannot receive the URL scheme. */
  submitSignInCode(code: string): Promise<void>;
  cancelSignIn(): Promise<void>;
  dismissAccountError(): Promise<void>;
  /** Rejects with a message for the user when the name was not saved. */
  updateAccountName(name: AccountName): Promise<void>;
  requestAccountDeletion(): Promise<void>;
  confirmAccountDeletion(): Promise<void>;
  cancelAccountDeletion(): Promise<void>;
  retryAccountDeletion(): Promise<void>;
  getInsights(): Promise<Insights>;
  /** Fires after each counted session and after a clear, with the whole value. */
  onInsights(listener: (insights: Insights) => void): () => void;
  /** Rejects with a message for the user when the file could not be removed. */
  clearInsights(): Promise<void>;
  /** Rejects when the helper does not answer in time. */
  getInstalledApps(): Promise<InstalledApp[]>;
  /** Icons of apps from the last installed-app list. Leaves out any it could not render. */
  getAppIcons(bundleIds: readonly BundleId[]): Promise<AppIcons>;
  /** Applies one assignment change to the saved settings. Rejects with a message for the user when the save failed. */
  editAssignments(edit: AssignmentEdit): Promise<void>;
  getLastTransform(): Promise<LastTransform | null>;
  /** Fires after every change, with the whole value; null once Transforms are turned off. */
  onLastTransform(listener: (value: LastTransform | null) => void): () => void;
  copyLastTransform(which: "before" | "after"): Promise<void>;
  /** Waits for the launch read, so an empty list means no meetings. */
  getMeetings(): Promise<MeetingsState>;
  /** Fires after every change to a meeting, the folders or the settings; `applyMeetingsChange` folds it in. */
  onMeetings(listener: (change: MeetingsChange) => void): () => void;
  /** Null when the meeting is gone. */
  getMeeting(id: MeetingId): Promise<MeetingDetail | null>;
  /** A blank title clears it, so the summary can generate one. */
  renameMeeting(id: MeetingId, title: string): Promise<void>;
  /** Names one of the meeting's speakers everywhere it shows; a blank name brings back "Speaker N". */
  renameMeetingSpeaker(id: MeetingId, speakerId: SpeakerId, name: string): Promise<void>;
  /** Keeps a suggested or automatic name as the user's own. */
  confirmSpeaker(id: MeetingId, speakerId: SpeakerId): Promise<void>;
  /** Drops a suggested or automatic name, bringing back "Speaker N". */
  rejectSpeakerSuggestion(id: MeetingId, speakerId: SpeakerId): Promise<void>;
  /** People the user confirmed in a meeting while Recognize voices was on. */
  getPeople(): Promise<readonly KnownPerson[]>;
  /** Also renames every meeting speaker linked to the person. */
  renamePerson(id: PersonId, name: string): Promise<void>;
  /** Deletes the person's voice samples and stops matching them; the person stays. */
  forgetPersonVoice(id: PersonId): Promise<void>;
  /**
   * Records that the person agreed to have their voice remembered, so naming them in a meeting
   * keeps a sample again. No-op when their voice is already remembered.
   */
  rememberPersonVoice(id: PersonId): Promise<void>;
  deletePerson(id: PersonId): Promise<void>;
  updateMeetingNotes(id: MeetingId, notes: string): Promise<void>;
  /** Deletes the meeting with its transcript, notes and any audio. */
  deleteMeeting(id: MeetingId): Promise<void>;
  createFolder(draft: FolderDraft): Promise<Folder>;
  updateFolder(id: FolderId, draft: FolderDraft): Promise<void>;
  deleteFolder(id: FolderId): Promise<void>;
  setMeetingInFolder(meetingId: MeetingId, folderId: FolderId, inFolder: boolean): Promise<void>;
  /** Titles, summaries, notes and full transcripts, in list order. */
  searchMeetings(query: string): Promise<MeetingSearchHit[]>;
  updateMeetingsSettings(patch: MeetingsSettingsPatch): Promise<void>;
  copyMeetingMarkdown(id: MeetingId): Promise<void>;
  /** Opens a save dialog for a .md file. */
  exportMeetingMarkdown(id: MeetingId): Promise<"saved" | "cancelled">;
  startMeeting(): Promise<MeetingCommandResult | SignInRequired>;
  /** What the meeting shortcut does: stops the meeting that records or is paused, or starts one. */
  toggleMeeting(): Promise<MeetingCommandResult | SignInRequired>;
  pauseMeeting(id: MeetingId): Promise<MeetingCommandResult>;
  resumeMeeting(id: MeetingId): Promise<MeetingCommandResult | SignInRequired>;
  stopMeeting(id: MeetingId): Promise<MeetingCommandResult>;
  /** Answers "Started by mistake?" for a very short recording. */
  keepMeeting(id: MeetingId): Promise<MeetingCommandResult>;
  discardMeeting(id: MeetingId): Promise<MeetingCommandResult>;
  generateMeetingSummary(id: MeetingId): Promise<MeetingCommandResult>;
  /** Runs a failed final pass again over the audio it kept. */
  retryMeetingTranscript(id: MeetingId): Promise<MeetingCommandResult>;
  /** Deletes the audio a failed final pass kept; the live transcript stays the transcript. */
  deleteMeetingAudio(id: MeetingId): Promise<MeetingCommandResult>;
  /** Shows the floating notepad for the current meeting without taking focus. */
  openNotepad(): Promise<void>;
  /** Fires as transcript lines are saved during a meeting. */
  onMeetingTranscript(listener: (change: MeetingTranscriptChange) => void): () => void;
  /** Fires with unconfirmed text while a meeting records, for the live view. */
  onMeetingPartial(listener: (partial: MeetingPartial) => void): () => void;
  /** Takes a notice off the Meetings page, and off the notepad when it shows the same one. */
  dismissMeetingNotice(key: number): Promise<void>;
  /** Fires when main brings the window up on a meeting, as when its summary is ready. */
  onOpenMeeting(listener: (request: OpenMeetingRequest) => void): () => void;
};

export type MeetingControls = Pick<
  HubApi,
  | "getMeeting"
  | "updateMeetingNotes"
  | "pauseMeeting"
  | "resumeMeeting"
  | "stopMeeting"
  | "keepMeeting"
  | "discardMeeting"
  | "onMeetingTranscript"
  | "onMeetingPartial"
>;

export type NotepadApi = Pick<WindowApi, "diagnosticsStartedAtLaunch"> &
  MeetingControls & {
    /** Null when the notepad's meeting is gone. */
    getNotepad(): Promise<NotepadSnapshot | null>;
    onNotepad(listener: (state: NotepadSnapshot | null) => void): () => void;
    /** Answers a prompt that needs nothing else, such as "Keep recording". */
    dismissMeetingPrompt(): Promise<void>;
    /** Brings the Voice window forward on the meeting's summary. */
    viewMeetingSummary(id: MeetingId): Promise<void>;
  };

export type VoiceApi = PillApi | HubApi | NotepadApi;

export const Channel = {
  checkForUpdates: "voice:checkForUpdates",
  downloadUpdate: "voice:downloadUpdate",
  restartForUpdate: "voice:restartForUpdate",
  requestRestart: "voice:requestRestart",
  openRelease: "voice:openRelease",
  getSnapshot: "voice:getSnapshot",
  snapshot: "voice:snapshot",
  getPillSnapshot: "voice:getPillSnapshot",
  pillSnapshot: "voice:pillSnapshot",
  level: "voice:level",
  updateSettings: "voice:updateSettings",
  requestPermission: "voice:requestPermission",
  downloadSpeakerModel: "voice:downloadSpeakerModel",
  watchMeetingPermissions: "voice:watchMeetingPermissions",
  setOpenAtLogin: "voice:setOpenAtLogin",
  startMicrophoneTest: "voice:startMicrophoneTest",
  stopMicrophoneTest: "voice:stopMicrophoneTest",
  installModel: "voice:installModel",
  uninstallModel: "voice:uninstallModel",
  getHistory: "voice:getHistory",
  history: "voice:history",
  copyHistoryEntry: "voice:copyHistoryEntry",
  deleteHistoryEntry: "voice:deleteHistoryEntry",
  clearHistory: "voice:clearHistory",
  setHistoryRetention: "voice:setHistoryRetention",
  signIn: "voice:signIn",
  signOut: "voice:signOut",
  submitSignInCode: "voice:submitSignInCode",
  cancelSignIn: "voice:cancelSignIn",
  dismissAccountError: "voice:dismissAccountError",
  updateAccountName: "voice:updateAccountName",
  requestAccountDeletion: "voice:requestAccountDeletion",
  confirmAccountDeletion: "voice:confirmAccountDeletion",
  cancelAccountDeletion: "voice:cancelAccountDeletion",
  retryAccountDeletion: "voice:retryAccountDeletion",
  getInsights: "voice:getInsights",
  insights: "voice:insights",
  clearInsights: "voice:clearInsights",
  getInstalledApps: "voice:getInstalledApps",
  getAppIcons: "voice:getAppIcons",
  editAssignments: "voice:editAssignments",
  getLastTransform: "voice:getLastTransform",
  lastTransform: "voice:lastTransform",
  copyLastTransform: "voice:copyLastTransform",
  getMeetings: "voice:getMeetings",
  meetings: "voice:meetings",
  getMeeting: "voice:getMeeting",
  renameMeeting: "voice:renameMeeting",
  renameMeetingSpeaker: "voice:renameMeetingSpeaker",
  confirmSpeaker: "voice:confirmSpeaker",
  rejectSpeakerSuggestion: "voice:rejectSpeakerSuggestion",
  getPeople: "voice:getPeople",
  renamePerson: "voice:renamePerson",
  forgetPersonVoice: "voice:forgetPersonVoice",
  rememberPersonVoice: "voice:rememberPersonVoice",
  deletePerson: "voice:deletePerson",
  updateMeetingNotes: "voice:updateMeetingNotes",
  deleteMeeting: "voice:deleteMeeting",
  createFolder: "voice:createFolder",
  updateFolder: "voice:updateFolder",
  deleteFolder: "voice:deleteFolder",
  setMeetingInFolder: "voice:setMeetingInFolder",
  searchMeetings: "voice:searchMeetings",
  updateMeetingsSettings: "voice:updateMeetingsSettings",
  copyMeetingMarkdown: "voice:copyMeetingMarkdown",
  exportMeetingMarkdown: "voice:exportMeetingMarkdown",
  startMeeting: "voice:startMeeting",
  toggleMeeting: "voice:toggleMeeting",
  pauseMeeting: "voice:pauseMeeting",
  resumeMeeting: "voice:resumeMeeting",
  stopMeeting: "voice:stopMeeting",
  keepMeeting: "voice:keepMeeting",
  discardMeeting: "voice:discardMeeting",
  generateMeetingSummary: "voice:generateMeetingSummary",
  retryMeetingTranscript: "voice:retryMeetingTranscript",
  deleteMeetingAudio: "voice:deleteMeetingAudio",
  meetingTranscript: "voice:meetingTranscript",
  meetingPartial: "voice:meetingPartial",
  dismissMeetingNotice: "voice:dismissMeetingNotice",
  openNotepad: "voice:openNotepad",
  setPillClickable: "voice:setPillClickable",
  allowPermission: "voice:allowPermission",
  getNotepad: "voice:getNotepad",
  notepad: "voice:notepad",
  dismissMeetingPrompt: "voice:dismissMeetingPrompt",
  viewMeetingSummary: "voice:viewMeetingSummary",
  openMeeting: "voice:openMeeting",
} as const;
