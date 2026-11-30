import { account } from "./settings/account.ts";
import { general } from "./settings/general.ts";
import { meetingSettings } from "./settings/meetingSettings.ts";
import { models } from "./settings/models.ts";
import { parts } from "./settings/parts.ts";
import { privacy } from "./settings/privacy.ts";
import { shortcuts } from "./settings/shortcuts.ts";
import { system } from "./settings/system.ts";

export const settings = {
  ...parts,
  ...general,
  ...system,
  ...models,
  ...shortcuts,
  ...account,
  ...privacy,
  ...meetingSettings,
} as const;
