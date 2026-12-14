import { applyHistoryChange, type HistoryState } from "../shared/history.ts";
import { useRead, type Change, type Read } from "./useRead.ts";
import { hubApi } from "./voice.ts";

const getHistory = () => hubApi().getHistory();
const onHistory = (apply: (change: Change<HistoryState>) => void) =>
  hubApi().onHistory((change) =>
    apply((held) => applyHistoryChange(held ?? null, change) ?? undefined),
  );

export const useHistory = (): Read<HistoryState> => useRead(getHistory, onHistory);
