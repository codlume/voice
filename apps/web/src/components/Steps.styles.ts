import * as stylex from "@stylexjs/stylex";

import { color, radius, space } from "../tokens.stylex.ts";

export const styles = stylex.create({
  list: {
    display: "grid",
    gridTemplateColumns: {
      default: "1fr",
      "@media (min-width: 900px)": "repeat(3, minmax(0, 1fr))",
    },
    gap: { default: 48, "@media (min-width: 900px)": 28 },
    margin: 0,
    marginTop: { default: 48, "@media (min-width: 900px)": 72 },
    padding: 0,
    listStyle: "none",
  },
  step: { display: "flex", flexDirection: "column", minWidth: 0 },
  stage: {
    display: "grid",
    placeItems: "center",
    height: 240,
    marginBottom: space.xl,
    paddingInline: space.lg,
    borderRadius: radius.xl,
    backgroundColor: color.sand,
  },
  keys: { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: space.md },
  insert: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: space.lg,
    width: "100%",
    maxWidth: 300,
  },
  insertText: { margin: 0 },
  number: {
    margin: 0,
    marginBottom: space.sm,
    color: color.tomatoText,
    fontSize: 14,
    fontWeight: 700,
    letterSpacing: "0.08em",
  },
  body: {
    margin: 0,
    marginTop: space.md,
    maxWidth: 420,
    color: color.muted,
    fontSize: 17,
    lineHeight: 1.5,
  },
});
