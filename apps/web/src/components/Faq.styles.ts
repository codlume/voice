import * as stylex from "@stylexjs/stylex";

import { color, font, radius, space } from "../tokens.stylex.ts";

export const questionMarker = stylex.defaultMarker();

export const styles = stylex.create({
  panel: { paddingBottom: `calc(${radius.panel} + ${space.section})` },
  inner: { maxWidth: 880 },
  list: { marginTop: { default: 40, "@media (min-width: 900px)": 64 } },
  item: {
    borderTopWidth: 2,
    borderTopStyle: "solid",
    borderTopColor: color.lineOnDark,
    borderBottomWidth: { default: 0, ":last-child": 2 },
    borderBottomStyle: "solid",
    borderBottomColor: color.lineOnDark,
  },
  question: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.lg,
    paddingBlock: 22,
    cursor: "pointer",
    fontFamily: font.serif,
    fontSize: "clamp(21px, 2.4vw, 26px)",
    lineHeight: 1.2,
    letterSpacing: "-0.01em",
  },
  icon: {
    position: "relative",
    flexShrink: 0,
    width: 32,
    height: 32,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: color.lineOnDark,
    borderRadius: radius.round,
  },
  stroke: {
    position: "absolute",
    top: "50%",
    left: "50%",
    width: 12,
    height: 2,
    marginTop: -1,
    marginLeft: -6,
    backgroundColor: color.onDark,
    transitionProperty: "transform",
    transitionDuration: { default: "0s", "@media (prefers-reduced-motion: no-preference)": "0.2s" },
  },
  strokeVertical: {
    transform: {
      default: "rotate(90deg)",
      [stylex.when.ancestor(":is([open])")]: "rotate(0deg)",
    },
  },
  answer: {
    margin: 0,
    maxWidth: 680,
    paddingBottom: 26,
    color: color.onDarkMuted,
    fontSize: 17,
    lineHeight: 1.6,
  },
});
