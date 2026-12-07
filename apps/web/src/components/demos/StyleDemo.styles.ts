import * as stylex from "@stylexjs/stylex";

import { color, radius } from "../../tokens.stylex.ts";

export const styles = stylex.create({
  panel: { gap: 14, paddingBlock: 18 },
  category: { minWidth: 0 },
  segments: {
    display: "flex",
    padding: 3,
    borderRadius: radius.round,
    backgroundColor: color.sand,
  },
  segment: {
    flex: 1,
    paddingBlock: 6,
    paddingInline: 8,
    borderRadius: radius.round,
    fontSize: 13,
    fontWeight: 600,
    textAlign: "center",
    whiteSpace: "nowrap",
    color: color.muted,
  },
  active: { backgroundColor: color.ink, color: color.onDark },
});
