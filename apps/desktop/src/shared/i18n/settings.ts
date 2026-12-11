import { account } from "./settings/account.ts";
import { general } from "./settings/general.ts";
import { meetingSettings } from "./settings/meetingSettings.ts";
import { models } from "./settings/models.ts";
import { parts } from "./settings/parts.ts";
import { people } from "./settings/people.ts";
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
  ...people,
  ...meetingSettings,
} as const;
