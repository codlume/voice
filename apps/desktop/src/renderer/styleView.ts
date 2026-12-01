import type { InstalledApp } from "../shared/api.ts";
import {
  BUILT_IN_APPS,
  parseBundleId,
  parseHost,
  type BundleId,
  type Category,
  type Host,
} from "../shared/app-categories.ts";
import { t, type MessageKey } from "../shared/i18n/catalog.ts";
import { assignedCategory, assignmentKey, type Assignment } from "../shared/style.ts";

const BANNER_ICONS = 4;

const CATEGORY_LABELS = {
  personal: "styleCategoryPersonal",
  work: "styleCategoryWork",
  email: "styleCategoryEmail",
  other: "styleCategoryOther",
} as const satisfies Record<Category, MessageKey>;

export const categoryLabel = (category: Category, locale: string | undefined) =>
  t(locale, CATEGORY_LABELS[category]);

export const VOICE_BUNDLE_ID = parseBundleId("com.voice.app");

type BannerApp = { bundleId: BundleId; name: string };

type Banner = { shown: BannerApp[]; overflow: string[] };

export type Chip = { key: string; assignment: Assignment; bundleId: BundleId | null; name: string };

export type PickerRow = { bundleId: BundleId; name: string; current: Category | null };

const catalogNames = new Map<BundleId, string>(
  BUILT_IN_APPS.map(({ bundleId, name }) => [bundleId, name]),
);

// Labels that name a build of the app, not the app.
const BUILD_LABELS = new Set(["app", "client", "desktop", "mac", "macos", "osx"]);

// Nothing on this Mac names the app, so it was usually uninstalled. Never show the raw id.
function nameFromBundleId(bundleId: BundleId, locale: string | undefined): string {
  const labels = bundleId.split(".");
  const label = (labels.length > 1 ? labels.slice(1) : labels).findLast(
    (l) => /^[a-z]+(?:[-_][a-z]+)*$/.test(l) && !BUILD_LABELS.has(l),
  );
  if (label === undefined) return t(locale, "styleUnknownApp");
  return label
    .split(/[-_]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function appNames(
  assignments: readonly Assignment[],
  installed: readonly InstalledApp[],
  locale: string | undefined,
): (bundleId: BundleId) => string {
  const assigned = new Map(
    assignments.flatMap((a) => (a.kind === "app" ? [[a.bundleId, a.name] as const] : [])),
  );
  const installedNames = new Map(installed.map(({ bundleId, name }) => [bundleId, name]));
  return (bundleId) =>
    assigned.get(bundleId) ??
    catalogNames.get(bundleId) ??
    installedNames.get(bundleId) ??
    nameFromBundleId(bundleId, locale);
}

export function bannerApps(
  category: Category,
  installed: readonly InstalledApp[],
  assignments: readonly Assignment[],
): Banner {
  const installedIds = new Set(installed.map((app) => app.bundleId));
  const moved = new Set(assignments.flatMap((a) => (a.kind === "app" ? [a.bundleId] : [])));
  const byName = new Map<string, BannerApp>();
  for (const { bundleId, name, category: of } of BUILT_IN_APPS) {
    if (
      of === category &&
      installedIds.has(bundleId) &&
      !moved.has(bundleId) &&
      !byName.has(name)
    ) {
      byName.set(name, { bundleId, name });
    }
  }
  const apps = [...byName.values()];
  return {
    shown: apps.slice(0, BANNER_ICONS),
    overflow: apps.slice(BANNER_ICONS).map(({ name }) => name),
  };
}

export function chips(category: Category, assignments: readonly Assignment[]): Chip[] {
  return assignments.flatMap((assignment): Chip[] => {
    if (assignment.category !== category) return [];
    return assignment.kind === "app"
      ? [
          {
            key: assignmentKey(assignment),
            assignment,
            bundleId: assignment.bundleId,
            name: assignment.name,
          },
        ]
      : [{ key: assignmentKey(assignment), assignment, bundleId: null, name: assignment.host }];
  });
}

const assignable = ({ browser, bundleId }: InstalledApp) =>
  !browser && bundleId !== VOICE_BUNDLE_ID;

const searchRank = (name: string, query: string): number | null => {
  const lower = name.toLocaleLowerCase();
  if (lower.startsWith(query)) return 0;
  if (lower.split(/[\s.-]+/).some((word) => word.startsWith(query))) return 1;
  return lower.includes(query) ? 2 : null;
};

export function pickerRows(
  installed: readonly InstalledApp[],
  assignments: readonly Assignment[],
  query: string,
  locale: string | undefined,
): PickerRow[] {
  const q = query.trim().toLocaleLowerCase();
  const nameOf = appNames([], installed, locale);
  return installed
    .filter(assignable)
    .flatMap(({ bundleId }) => {
      const name = nameOf(bundleId);
      const rank = searchRank(name, q);
      if (rank === null) return [];
      const current = assignedCategory({ bundleId, host: null }, assignments);
      return [{ row: { bundleId, name, current }, rank }];
    })
    .toSorted((a, b) => a.rank - b.rank || a.row.name.localeCompare(b.row.name))
    .map(({ row }) => row);
}

export const rowHint = (
  { current }: PickerRow,
  category: Category,
  locale: string | undefined,
): string | null =>
  current !== null && current !== category
    ? t(locale, "styleInCategory", { category: categoryLabel(current, locale) })
    : null;

export type SiteInput =
  | { kind: "empty" }
  | { kind: "invalid"; message: string }
  | { kind: "add"; host: Host; message: string };

export function siteInput(
  input: string,
  category: Category,
  assignments: readonly Assignment[],
  locale: string | undefined,
): SiteInput {
  if (input.trim() === "") return { kind: "empty" };
  const host = parseHost(input);
  if (host === null) return { kind: "invalid", message: t(locale, "styleSiteInvalid") };
  const now = assignedCategory({ bundleId: null, host }, assignments);
  const message =
    now === category
      ? t(locale, "styleSiteAlreadyIn", { host, category: categoryLabel(category, locale) })
      : now === null
        ? t(locale, "styleSiteAdds", { host })
        : t(locale, "styleSiteMoves", { host, category: categoryLabel(now, locale) });
  return { kind: "add", host, message };
}
