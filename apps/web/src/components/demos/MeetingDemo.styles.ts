import * as stylex from "@stylexjs/stylex";

import { color, font, radius } from "../../tokens.stylex.ts";

export const styles = stylex.create({
  panel: { gap: 12, paddingBlock: 18 },
  title: {
    margin: 0,
    paddingBottom: 10,
    borderBottomWidth: 2,
    borderBottomStyle: "solid",
    borderBottomColor: color.sand,
    fontFamily: font.serif,
    fontSize: 22,
    letterSpacing: "-0.01em",
  },
  line: { display: "flex", alignItems: "baseline", gap: 10 },
  speaker: {
    flexShrink: 0,
    minWidth: 58,
    paddingBlock: 2,
    paddingInline: 8,
    borderRadius: radius.round,
    fontSize: 12,
    fontWeight: 700,
    textAlign: "center",
  },
  you: { backgroundColor: color.apricot },
  others: { backgroundColor: color.sky },
  actions: { paddingTop: 6 },
});
