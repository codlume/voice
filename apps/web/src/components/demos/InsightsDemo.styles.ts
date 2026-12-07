import * as stylex from "@stylexjs/stylex";

import { color, font } from "../../tokens.stylex.ts";

export const styles = stylex.create({
  stats: { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 },
  stat: { minWidth: 0, paddingInline: 12 },
  value: {
    margin: 0,
    fontFamily: font.serif,
    fontSize: "clamp(20px, 2.2vw, 26px)",
    lineHeight: 1.05,
    letterSpacing: "-0.02em",
  },
  chart: {
    display: "flex",
    alignItems: "flex-end",
    gap: 10,
    height: 140,
  },
  bar: { flex: 1, borderRadius: 6, backgroundColor: color.ink },
  today: { backgroundColor: color.tomato },
});
