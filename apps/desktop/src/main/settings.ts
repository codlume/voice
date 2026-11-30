import { readFileSync } from "node:fs";
import { readFile, rename } from "node:fs/promises";
import * as NodePath from "node:path";
import { isDeepStrictEqual } from "node:util";

import { WRITING_STYLES, type WritingStyle } from "@voice/cleanup/style";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { MicrophoneSchema } from "../shared/microphone.ts";

import type { Settings, SettingsPatch, UpdateChannel } from "../shared/api.ts";

import {
  CONSENTS,
  DEFAULT_SETTINGS,
  hotkeys,
  LOWER_AUDIO_STEP_PERCENT,
  MAX_LOWER_AUDIO_PERCENT,
  MAX_PAGE_ANIMATION_MS,
  MIN_LOWER_AUDIO_PERCENT,
  MIN_PAGE_ANIMATION_MS,
  PAGE_ANIMATION_STEP_MS,
  THEMES,
  UPDATE_CHANNELS,
} from "../shared/api.ts";
import { parseDictionary } from "../shared/dictionary.ts";
import { parseDictationLanguage, systemDictationLanguage } from "../shared/dictation-language.ts";
import { UI_LANGUAGE_SETTINGS } from "../shared/i18n/locale.ts";
import { parseSnippets } from "../shared/snippets.ts";
import { DEFAULT_MEETING_SHORTCUT } from "../shared/meetings.ts";
import {
  parseShortcut,
  parseTransformSettings,
  sameShortcut,
  type Shortcut,
  type TransformSettings,
} from "../shared/transforms.ts";
import type { Category } from "../shared/app-categories.ts";
import { DEFAULT_STYLES, parseAssignments, type CategoryStyles } from "../shared/style.ts";
import { SettingsPatchSchema } from "../shared/settings-patch.ts";
import { parseZoomLevel } from "../shared/zoom.ts";
import { writeFileAtomic } from "./atomic-file.ts";
import type { Log } from "./diagnostics-scrub.ts";

const STYLE_BY_LEGACY_STYLING = new Map<unknown, WritingStyle>([
  ["casual", "veryCasual"],
  ["semi-casual", "casual"],
  ["semi-formal", "formal"],
  ["formal", "formal"],
]);

const pick = <const T extends readonly string[], F extends T[number] | null>(
  values: T,
  v: unknown,
  fallback: F,
): T[number] | F => (typeof v === "string" && values.includes(v) ? (v as T[number]) : fallback);

const flag = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

const pageAnimationMs = (v: unknown) =>
  typeof v === "number" &&
  v % PAGE_ANIMATION_STEP_MS === 0 &&
  v >= MIN_PAGE_ANIMATION_MS &&
  v <= MAX_PAGE_ANIMATION_MS
    ? v
    : DEFAULT_SETTINGS.pageAnimationMs;

const lowerAudioByPercent = (v: unknown) =>
  typeof v === "number" &&
  v % LOWER_AUDIO_STEP_PERCENT === 0 &&
  v >= MIN_LOWER_AUDIO_PERCENT &&
  v <= MAX_LOWER_AUDIO_PERCENT
    ? v
    : DEFAULT_SETTINGS.lowerAudioByPercent;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const record = (v: unknown): Record<string, unknown> => (isRecord(v) ? v : {});

function parseStyles(c: Record<string, unknown>): CategoryStyles {
  const { styles } = c;
  const legacyGlobalStyle = pick(
    WRITING_STYLES,
    c.style,
    STYLE_BY_LEGACY_STYLING.get(c.styling) ?? null,
  );
  const style = (category: Category): WritingStyle =>
    isRecord(styles)
      ? pick(WRITING_STYLES, styles[category], DEFAULT_STYLES[category])
      : (legacyGlobalStyle ?? DEFAULT_STYLES[category]);
  return {
    personal: style("personal"),
    work: style("work"),
    email: style("email"),
    other: style("other"),
  };
}

function parseMeetingShortcut(raw: unknown, transforms: TransformSettings): Shortcut | null {
  const shortcut = raw === undefined ? DEFAULT_MEETING_SHORTCUT : parseShortcut(raw);
  if (shortcut === null) return null;
  const taken = transforms.items.some(
    (transform) => transform.shortcut && sameShortcut(transform.shortcut, shortcut),
  );
  return taken ? null : shortcut;
}

export function parseSettings(raw: unknown, defaultChannel: UpdateChannel = "stable"): Settings {
  const r = record(raw);
  const c = record(r.cleanup);
  const d = DEFAULT_SETTINGS.cleanup;
  const hotkey = pick(hotkeys, r.hotkey, DEFAULT_SETTINGS.hotkey);
  const toggleHotkey = pick(hotkeys, r.toggleHotkey, null);
  const transforms = parseTransformSettings(r.transforms);
  return {
    microphone: Option.getOrNull(Schema.decodeUnknownOption(MicrophoneSchema)(r.microphone)),
    hotkey,
    toggleHotkey: toggleHotkey === hotkey ? null : toggleHotkey,
    updateChannel: pick(UPDATE_CHANNELS, r.updateChannel, defaultChannel),
    dictationLanguage: parseDictationLanguage(r.dictationLanguage),
    uiLanguage: pick(UI_LANGUAGE_SETTINGS, r.uiLanguage, DEFAULT_SETTINGS.uiLanguage),
    theme: pick(THEMES, r.theme, DEFAULT_SETTINGS.theme),
    pageAnimationMs: pageAnimationMs(r.pageAnimationMs),
    lowerAudioWhileDictating: flag(
      r.lowerAudioWhileDictating,
      flag(r.muteWhileDictating, DEFAULT_SETTINGS.lowerAudioWhileDictating),
    ),
    lowerAudioByPercent:
      r.lowerAudioWhileDictating === undefined &&
      r.muteWhileDictating === true &&
      r.lowerAudioByPercent === undefined
        ? MAX_LOWER_AUDIO_PERCENT
        : lowerAudioByPercent(r.lowerAudioByPercent),
    copyToClipboard: flag(r.copyToClipboard, DEFAULT_SETTINGS.copyToClipboard),
    showInDock: flag(r.showInDock, DEFAULT_SETTINGS.showInDock),
    alwaysShowPill: flag(r.alwaysShowPill, DEFAULT_SETTINGS.alwaysShowPill),
    cleanup: {
      enabled: flag(c.enabled, d.enabled),
      styles: parseStyles(c),
      assignments: parseAssignments(c.assignments),
    },
    diagnostics: pick(CONSENTS, r.diagnostics, DEFAULT_SETTINGS.diagnostics),
    snippets: parseSnippets(r.snippets),
    dictionary: parseDictionary(r.dictionary),
    zoomLevel: parseZoomLevel(r.zoomLevel),
    transforms,
    meetingShortcut: parseMeetingShortcut(r.meetingShortcut, transforms),
  };
}

const decodePatch = Schema.decodeUnknownOption(SettingsPatchSchema, { onExcessProperty: "error" });

export function parseSettingsPatch(raw: unknown): SettingsPatch {
  return Option.getOrThrowWith(decodePatch(raw), () => new Error("Could not save these settings."));
}

export function applyPatch(
  settings: Settings,
  { cleanup, transforms, ...patch }: SettingsPatch,
): Settings {
  const next: Settings = {
    ...settings,
    ...patch,
    cleanup: {
      ...settings.cleanup,
      ...cleanup,
      styles: { ...settings.cleanup.styles, ...cleanup?.styles },
    },
    transforms: { ...settings.transforms, ...transforms },
  };
  return parseSettings(next);
}

type SettingsFile = {
  settings: Settings;
  /** No settings file existed, so `settings` holds choices made for a new user, not yet saved. */
  firstRun: boolean;
  save(next: Settings): Promise<void>;
};

// Synchronous because launch reads the diagnostics choice before Electron's ready event.
export function openSettings(
  file: string,
  {
    defaultChannel = "stable",
    systemLanguages = [],
    log,
  }: { defaultChannel?: UpdateChannel; systemLanguages?: readonly string[]; log?: Log } = {},
): SettingsFile {
  let raw: unknown = null;
  let firstRun = false;
  let launchIgnoredFile = false;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    firstRun = (error as NodeJS.ErrnoException).code === "ENOENT";
    launchIgnoredFile = !firstRun;
  }
  const parsed = parseSettings(raw, defaultChannel);
  const settings = firstRun
    ? { ...parsed, dictationLanguage: systemDictationLanguage(systemLanguages) }
    : parsed;
  let saved: Record<string, unknown> = settings;
  return {
    settings,
    firstRun,
    async save(next) {
      const { muteWhileDictating: _migrated, ...onDisk } = await recordOnDisk(
        file,
        launchIgnoredFile,
        log,
      );
      launchIgnoredFile = false;
      const wanted: Record<string, unknown> = next;
      const merged: Record<string, unknown> = { ...onDisk, ...next };
      const kept = new Set(
        Object.keys(next).filter(
          (key) => key in onDisk && isDeepStrictEqual(wanted[key], saved[key]),
        ),
      );
      for (const key of kept) merged[key] = onDisk[key];
      while (kept.size > 0) {
        const reread: Record<string, unknown> = parseSettings(merged, defaultChannel);
        const stale = [...kept].filter((key) => !isDeepStrictEqual(wanted[key], reread[key]));
        if (stale.length === 0) break;
        for (const key of stale) {
          merged[key] = wanted[key];
          kept.delete(key);
        }
      }
      await writeFileAtomic(file, `${JSON.stringify(merged, null, 2)}\n`, { mode: 0o600 });
      saved = next;
    },
  };
}

async function recordOnDisk(
  file: string,
  launchIgnoredFile: boolean,
  log?: Log,
): Promise<Record<string, unknown>> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
  if (!launchIgnoredFile) {
    try {
      return record(JSON.parse(text));
    } catch {}
  }
  const aside = `${file}.unreadable-${new Date().toISOString().replaceAll(":", "-")}`;
  await rename(file, aside);
  const why = launchIgnoredFile ? "could not be used when Voice started" : "is not JSON";
  log?.(`settings: the saved file ${why}, so it was moved to ${NodePath.basename(aside)}`);
  return {};
}
