import {
  toPillSnapshot,
  type HtmlLang,
  type PillSnapshot,
  type PillState,
  type Snapshot,
} from "../shared/api.ts";
import {
  meetingBanners,
  restartNotice,
  toPillMeeting,
  type MeetingFocus,
} from "./meeting-focus.ts";
import { dictating, toPillState, type Session } from "./session.ts";
import {
  toPillState as toTransformPillState,
  transforming,
  type TransformRun,
} from "./transform-run.ts";

export type AppState = Omit<Snapshot, "session" | "meetingNotices" | "restartNotice"> & {
  session: Session;
  transform: TransformRun;
  meeting: MeetingFocus;
  signInNotice: boolean;
};

export type Store = {
  readonly state: AppState;
  update(change: (state: AppState) => AppState): void;
  subscribe(listener: (state: AppState, previous: AppState) => void): () => void;
};

function pill(state: AppState): PillState {
  if (dictating(state.session)) return toPillState(state.session);
  if (state.signInNotice && !transforming(state.transform)) return { kind: "signInRequired" };
  return (
    toTransformPillState(state.transform, state.models.transform) ?? toPillState(state.session)
  );
}

export function toSnapshot(state: AppState): Snapshot {
  return {
    microphones: state.microphones,
    microphoneTest: state.microphoneTest,
    optionCharacters: state.optionCharacters,
    updates: state.updates,
    session: pill(state),
    permissions: state.permissions,
    loginItem: state.loginItem,
    speakerModel: state.speakerModel,
    models: state.models,
    settings: state.settings,
    systemLanguages: state.systemLanguages,
    account: state.account,
    access: state.access,
    signInGate: state.signInGate,
    meetingNotices: meetingBanners(state.meeting),
    restartNotice: restartNotice(state.meeting),
  };
}

export const pillSnapshot = (state: AppState): PillSnapshot & HtmlLang =>
  toPillSnapshot(toSnapshot(state), toPillMeeting(state.meeting));

export function createStore(initial: AppState): Store {
  let state = initial;
  const listeners = new Set<(state: AppState, previous: AppState) => void>();
  return {
    get state() {
      return state;
    },
    update(change) {
      const previous = state;
      state = change(previous);
      if (state === previous) return;
      for (const listener of listeners) listener(state, previous);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
