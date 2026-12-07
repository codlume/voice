import * as stylex from "@stylexjs/stylex";

import { color, font } from "../../tokens.stylex.ts";

export const styles = stylex.create({
  list: { gap: 0, paddingBlock: 6 },
  entry: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)",
    alignItems: "center",
    gap: 12,
    paddingBlock: 14,
    borderBottomWidth: { default: 2, ":last-child": 0 },
    borderBottomStyle: "solid",
    borderBottomColor: color.sand,
  },
  heard: { color: color.muted, fontStyle: "italic" },
  written: { fontFamily: font.mono, fontSize: 15, fontWeight: 700 },
});
