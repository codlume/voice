import * as stylex from "@stylexjs/stylex";

export const color = stylex.defineVars({
  page: "#f6f3ee",
  ink: "#1f1d1a",
  muted: "#5e5850",
  sand: "#e7e1d6",
  cream: "#fffdf8",
  deep: "#1c2b4a",
  apricot: "#ffd2a6",
  tomato: "#e8573a",
  tomatoText: "#b23c1f",
  mint: "#c9ecd9",
  sky: "#cfe0f5",
  onDark: "#f6f3ee",
  onDarkMuted: "rgba(246, 243, 238, 0.72)",
  lineOnDark: "rgba(246, 243, 238, 0.24)",
});

export const radius = stylex.defineVars({
  sm: "8px",
  md: "12px",
  lg: "20px",
  xl: "32px",
  panel: "clamp(32px, 6vw, 80px)",
  round: "999px",
});

export const space = stylex.defineVars({
  xs: "4px",
  sm: "8px",
  md: "12px",
  lg: "20px",
  xl: "32px",
  xxl: "48px",
  gutter: "clamp(20px, 4vw, 40px)",
  section: "clamp(72px, 10vw, 144px)",
});

export const font = stylex.defineVars({
  sans: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", "Helvetica Neue", Arial, sans-serif',
  serif:
    '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", "Hoefler Text", Garamond, Georgia, ui-serif, serif',
  mono: 'ui-monospace, "SF Mono", "Cascadia Code", Menlo, Consolas, monospace',
});
