import * as stylex from "@stylexjs/stylex";

import { color, radius, space } from "../tokens.stylex.ts";

const wide = "@media (min-width: 1000px)";

export const styles = stylex.create({
  section: { paddingTop: 0 },
  card: {
    display: "grid",
    gridTemplateColumns: { default: "1fr", [wide]: "minmax(0, 1fr) minmax(0, 1.1fr)" },
    gap: { default: 40, [wide]: 64 },
    paddingBlock: { default: 40, [wide]: 64 },
    paddingInline: { default: 24, [wide]: 56 },
    borderRadius: radius.xl,
    backgroundColor: color.sand,
  },
  intro: { minWidth: 0 },
  title: { fontSize: "clamp(40px, 5vw, 60px)" },
  more: { margin: 0, marginTop: space.xl },
  points: {
    display: "grid",
    gridTemplateColumns: {
      default: "1fr",
      "@media (min-width: 600px)": "repeat(2, minmax(0, 1fr))",
    },
    gap: space.lg,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  point: {
    padding: 22,
    borderRadius: radius.lg,
    backgroundColor: color.cream,
  },
  icon: { display: "block", color: color.ink },
  pointTitle: {
    margin: 0,
    marginTop: space.md,
    fontSize: 17,
    fontWeight: 700,
    lineHeight: 1.3,
  },
  pointBody: { margin: 0, marginTop: 6, color: color.muted, fontSize: 15, lineHeight: 1.5 },
});
