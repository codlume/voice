import { isDeepStrictEqual } from "node:util";

import { Channel, type SnapshotUpdate } from "../shared/api.ts";
import { pillSnapshot, toSnapshot, type AppState } from "./store.ts";

type SnapshotTarget = {
  isDestroyed(): boolean;
  readonly webContents: { send(channel: string, value: unknown): void };
};

export function publish(
  { hub, pill }: { hub: SnapshotTarget | undefined; pill: SnapshotTarget },
  state: AppState,
  previous: AppState,
) {
  if (hub && !hub.isDestroyed()) {
    const { settings, ...rest } = toSnapshot(state);
    const update: SnapshotUpdate = settings === previous.settings ? rest : { ...rest, settings };
    hub.webContents.send(Channel.snapshot, update);
  }
  const next = pillSnapshot(state);
  if (pill.isDestroyed() || isDeepStrictEqual(next, pillSnapshot(previous))) return;
  pill.webContents.send(Channel.pillSnapshot, next);
}
