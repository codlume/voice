import * as stylex from "@stylexjs/stylex";

import { color, font, space } from "../tokens.stylex.ts";

const wide = "@media (min-width: 900px)";
const stageWide = "@media (min-width: 1120px)";
const motion = "@media (prefers-reduced-motion: no-preference)";

export const styles = stylex.create({
  hero: {
    paddingTop: { default: 56, [wide]: 104 },
    paddingBottom: `calc(${space.section} + 40px)`,
  },
  stage: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: { default: "1fr", [stageWide]: "minmax(0, 1.25fr) auto minmax(0, 1fr)" },
    justifyItems: "center",
    alignItems: "center",
    rowGap: space.lg,
    columnGap: { default: 0, [stageWide]: 32 },
    marginTop: { default: 48, [stageWide]: 72 },
  },
  speech: {
    display: "block",
    width: "100%",
    maxWidth: { default: 520, [stageWide]: "none" },
    height: "auto",
    overflow: "visible",
  },
  track: {
    fill: "none",
    stroke: color.sand,
    strokeWidth: 30,
    strokeLinecap: "round",
  },
  speechText: {
    fill: color.muted,
    fontFamily: font.sans,
    fontSize: 21,
    fontWeight: 500,
    dominantBaseline: "central",
  },
  filler: {
    fill: color.tomato,
    textDecorationLine: "line-through",
  },
  moving: { display: { default: "none", [motion]: "inline" } },
  still: { display: { default: "inline", [motion]: "none" } },
  voice: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    marginTop: { default: 88, [stageWide]: 0 },
    marginInlineStart: { default: 0, [stageWide]: -40 },
    zIndex: 1,
  },
  key: {
    position: "absolute",
    bottom: "calc(100% + 18px)",
    display: "flex",
    alignItems: "center",
    gap: 10,
  },
  keyHint: {
    color: color.muted,
    fontSize: 13,
    fontWeight: 600,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
  },
  app: {
    width: "100%",
    maxWidth: 380,
    marginTop: { default: 8, [stageWide]: 0 },
    justifySelf: { default: "center", [stageWide]: "start" },
  },
});
