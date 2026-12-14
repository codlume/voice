import type { Insights } from "../shared/insights.ts";
import { useRead, type Change, type Read } from "./useRead.ts";
import { hubApi } from "./voice.ts";

const getInsights = () => hubApi().getInsights();
const onInsights = (apply: (change: Change<Insights>) => void) =>
  hubApi().onInsights((next) => apply(() => next));

export const useInsights = (): Read<Insights> => useRead(getInsights, onInsights);
