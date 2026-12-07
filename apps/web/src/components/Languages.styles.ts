import * as stylex from "@stylexjs/stylex";

import { color, space } from "../tokens.stylex.ts";

export const styles = stylex.create({
  section: { paddingTop: 0 },
  layout: {
    display: "grid",
    gridTemplateColumns: {
      default: "1fr",
      "@media (min-width: 1000px)": "minmax(0, 0.9fr) minmax(0, 1.1fr)",
    },
    alignItems: "center",
    gap: { default: 40, "@media (min-width: 1000px)": 72 },
  },
  uiTitle: { margin: 0, marginTop: space.xl, fontSize: 17, fontWeight: 700 },
  uiList: { margin: 0, marginTop: 6, color: color.muted, fontSize: 16 },
  chips: {
    display: "flex",
    flexWrap: "wrap",
    gap: 10,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  auto: { borderColor: color.ink, backgroundColor: color.apricot },
});
