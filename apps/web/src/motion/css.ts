import a from "./a/style.css?inline";
import b from "./b/style.css?inline";
import c from "./c/style.css?inline";
import micro from "./micro/style.css?inline";
import type { Motion } from "./motion.ts";

// Each layer's CSS reaches the page only when its switch is on, so the baseline pays nothing.
export const motionCss = (motion: Motion): string =>
  [
    motion.anim === "a" && a,
    motion.anim === "b" && b,
    motion.anim === "c" && c,
    motion.micro && micro,
  ]
    .filter(Boolean)
    .join("\n");
