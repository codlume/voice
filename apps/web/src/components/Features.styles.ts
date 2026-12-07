import * as stylex from "@stylexjs/stylex";

import { color, radius, space } from "../tokens.stylex.ts";

const wide = "@media (min-width: 900px)";
const scrollDriven = "@supports (animation-timeline: view())";
const motion = "@media (prefers-reduced-motion: no-preference)";

const brighten = stylex.keyframes({
  from: { opacity: 0.3, transform: "translateY(24px)" },
  to: { opacity: 1, transform: "none" },
});

export const styles = stylex.create({
  section: { paddingTop: 0 },
  rows: {
    display: "flex",
    flexDirection: "column",
    gap: { default: 72, [wide]: 120 },
    marginTop: { default: 56, [wide]: 96 },
  },
  row: {
    display: "grid",
    gridTemplateColumns: { default: "1fr", [wide]: "repeat(2, minmax(0, 1fr))" },
    alignItems: "center",
    gap: { default: 28, [wide]: 72 },
    animationName: { default: null, [scrollDriven]: { default: null, [motion]: brighten } },
    animationTimingFunction: "linear",
    animationFillMode: "both",
    animationDuration: { default: null, [scrollDriven]: "auto" },
    animationTimeline: { default: null, [scrollDriven]: "view()" },
    animationRangeStart: { default: null, [scrollDriven]: "entry 0%" },
    animationRangeEnd: { default: null, [scrollDriven]: "cover 40%" },
  },
  card: {
    display: "grid",
    placeItems: "center",
    minHeight: { default: 320, [wide]: 440 },
    paddingBlock: { default: 28, [wide]: 48 },
    paddingInline: { default: 20, [wide]: 48 },
    borderRadius: radius.xl,
    backgroundColor: color.sand,
  },
  cardEnd: { order: { default: null, [wide]: 2 } },
  text: { minWidth: 0, maxWidth: 520 },
  name: {
    display: "flex",
    alignItems: "center",
    gap: space.sm,
    margin: 0,
    marginBottom: space.md,
    color: color.muted,
    fontSize: 14,
    fontWeight: 600,
    letterSpacing: "0.08em",
    textTransform: "uppercase",
  },
  badge: {
    paddingBlock: 3,
    paddingInline: 10,
    borderRadius: radius.round,
    backgroundColor: color.mint,
    color: color.ink,
    fontSize: 12,
    letterSpacing: "0.04em",
  },
  body: {
    margin: 0,
    marginTop: space.lg,
    color: color.muted,
    fontSize: 17,
    lineHeight: 1.55,
  },
});
