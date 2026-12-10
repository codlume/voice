import * as stylex from "@stylexjs/stylex";

const scroll = stylex.keyframes({
  from: { transform: "translateX(0)" },
  to: { transform: "translateX(calc(-100% / var(--marquee-copies)))" },
});

export const marquee = stylex.create({
  viewport: {
    overflow: "hidden",
    maskImage: "linear-gradient(to right, transparent, #000 8%, #000 92%, transparent)",
  },
  track: {
    display: "flex",
    width: "max-content",
    animationName: {
      default: null,
      "@media (prefers-reduced-motion: no-preference)": scroll,
    },
    animationTimingFunction: "linear",
    animationIterationCount: "infinite",
  },
  reverse: { animationDirection: "reverse" },
  list: {
    display: "flex",
    flexShrink: 0,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
});
