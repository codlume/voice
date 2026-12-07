import * as stylex from "@stylexjs/stylex";

import { color, font, space } from "../tokens.stylex.ts";

export const styles = stylex.create({
  footer: {
    marginTop: "auto",
    paddingTop: { default: 64, "@media (min-width: 900px)": 96 },
    paddingBottom: space.xl,
    overflow: "hidden",
  },
  top: {
    display: "grid",
    gridTemplateColumns: { default: "1fr", "@media (min-width: 900px)": "1fr 1.6fr" },
    gap: space.xxl,
  },
  tagline: {
    margin: 0,
    maxWidth: 360,
    fontFamily: font.serif,
    fontSize: "clamp(26px, 3vw, 34px)",
    lineHeight: 1.1,
    letterSpacing: "-0.02em",
  },
  columns: {
    display: "grid",
    gridTemplateColumns: {
      default: "repeat(2, 1fr)",
      "@media (min-width: 640px)": "repeat(3, 1fr)",
    },
    gap: space.xl,
  },
  heading: { marginBottom: space.md },
  list: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  link: {
    color: color.ink,
    fontSize: 16,
    fontWeight: 500,
    textDecoration: { default: "none", ":hover": "underline" },
    textUnderlineOffset: 4,
  },
  wordmark: {
    margin: 0,
    marginTop: { default: 56, "@media (min-width: 900px)": 80 },
    fontFamily: font.serif,
    fontSize: "clamp(120px, 30vw, 400px)",
    lineHeight: 0.8,
    letterSpacing: "-0.05em",
    textAlign: "center",
  },
  legal: {
    margin: 0,
    marginTop: space.xl,
    paddingTop: space.lg,
    borderTopWidth: 2,
    borderTopStyle: "solid",
    borderTopColor: color.sand,
    color: color.muted,
    fontSize: 14,
  },
});
