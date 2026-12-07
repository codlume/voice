import * as stylex from "@stylexjs/stylex";

import { color, font, radius } from "../tokens.stylex.ts";

export const styles = stylex.create({
  band: {
    paddingTop: `calc(${radius.panel} + 48px)`,
    paddingBottom: `calc(${radius.panel} + 64px)`,
  },
  rows: { display: "flex", flexDirection: "column", gap: 14, marginTop: 8 },
  chip: {
    flexShrink: 0,
    marginInlineEnd: 14,
    paddingBlock: 12,
    paddingInline: 24,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: color.lineOnDark,
    borderRadius: radius.round,
    color: color.onDark,
    fontFamily: font.serif,
    fontSize: "clamp(22px, 2.4vw, 30px)",
    lineHeight: 1.1,
    letterSpacing: "-0.01em",
    whiteSpace: "nowrap",
  },
});
