import * as stylex from "@stylexjs/stylex";

import { font, radius } from "../tokens.stylex.ts";

export const styles = stylex.create({
  panel: {
    borderBottomLeftRadius: radius.panel,
    borderBottomRightRadius: radius.panel,
    paddingBlock: "clamp(96px, 14vw, 180px)",
  },
  bar: { display: "flex", justifyContent: "center", marginBottom: 40 },
  title: {
    margin: 0,
    fontFamily: font.serif,
    fontSize: "clamp(56px, 11vw, 136px)",
    fontWeight: 400,
    lineHeight: 0.92,
    letterSpacing: "-0.035em",
    textWrap: "balance",
  },
});
