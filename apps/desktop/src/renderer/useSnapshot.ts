import { useEffect, useState } from "react";

import {
  applySnapshotUpdate,
  type HtmlLang,
  type PillSnapshot,
  type Snapshot,
} from "../shared/api.ts";
import { rethrowUncaught } from "./rethrowUncaught.ts";
import { hubApi, pillApi } from "./voice.ts";

export function useSnapshot(): Snapshot | null {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  useEffect(() => {
    void hubApi().getSnapshot().then(setSnapshot, rethrowUncaught);
    return hubApi().onSnapshot((update) =>
      setSnapshot((current) => applySnapshotUpdate(current, update)),
    );
  }, []);
  return snapshot;
}

export function usePillSnapshot(): (PillSnapshot & HtmlLang) | null {
  const [snapshot, setSnapshot] = useState<(PillSnapshot & HtmlLang) | null>(null);
  useEffect(() => {
    void pillApi().getPillSnapshot().then(setSnapshot, rethrowUncaught);
    return pillApi().onPillSnapshot(setSnapshot);
  }, []);
  return snapshot;
}
