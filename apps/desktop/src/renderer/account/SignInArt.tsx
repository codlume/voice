import * as stylex from "@stylexjs/stylex";
import { useSyncExternalStore } from "react";

import type { Hotkey } from "../../shared/api.ts";
import { t } from "../../shared/i18n/catalog.ts";
import { TITLEBAR_HEIGHT } from "../../shared/titlebar.ts";
import { hotkeyLabel } from "../hotkeys.ts";
import { useLocale } from "../locale.tsx";
import { color, font, motion, radius, space, text } from "../tokens.stylex.ts";

// Warm neutrals mixed from theme tokens, so the panel follows light and dark with the rest of Voice.
const panel = `color-mix(in oklab, ${color.warning} 6%, ${color.card})`;

// Eased poses with stepped segments: a layer that lasts a whole number of seconds steps every 1/30 s,
// so the drifting layers land on the same frames and the compositor draws a quarter as often as at 120 Hz.
const swell = stylex.keyframes({
  "0%": { transform: "translate3d(-4%, 1%, 0) scaleY(0.94) rotate(-0.5deg)" },
  "10%": { transform: "translate3d(-3.8%, 0.95%, 0) scaleY(0.943) rotate(-0.476deg)" },
  "20%": { transform: "translate3d(-3.24%, 0.81%, 0) scaleY(0.951) rotate(-0.405deg)" },
  "30%": { transform: "translate3d(-2.35%, 0.59%, 0) scaleY(0.965) rotate(-0.294deg)" },
  "40%": { transform: "translate3d(-1.24%, 0.31%, 0) scaleY(0.981) rotate(-0.155deg)" },
  "50%": { transform: "translate3d(0%, 0%, 0) scaleY(1) rotate(0deg)" },
  "60%": { transform: "translate3d(1.24%, -0.31%, 0) scaleY(1.019) rotate(0.155deg)" },
  "70%": { transform: "translate3d(2.35%, -0.59%, 0) scaleY(1.035) rotate(0.294deg)" },
  "80%": { transform: "translate3d(3.24%, -0.81%, 0) scaleY(1.049) rotate(0.405deg)" },
  "90%": { transform: "translate3d(3.8%, -0.95%, 0) scaleY(1.057) rotate(0.476deg)" },
  "100%": { transform: "translate3d(4%, -1%, 0) scaleY(1.06) rotate(0.5deg)" },
});

const styles = stylex.create({
  panel: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    height: "100%",
    overflow: "hidden",
    paddingBottom: 40,
    paddingInline: 40,
    borderRadius: radius.xl,
    backgroundColor: panel,
    color: color.foreground,
  },
  // The panel sits 16px in from the window's top, under the traffic lights.
  belowTitlebar: (titlebarHeight: number) => ({ paddingTop: titlebarHeight + 12 }),
  defs: { position: "absolute", width: 0, height: 0 },
  layer: { position: "absolute", inset: 0 },
  drifting: {
    animationName: { default: swell, [motion.reduced]: "none" },
    animationIterationCount: "infinite",
    animationDirection: "alternate",
  },
  drift: (seconds: number, offset: number) => ({
    animationDuration: `${seconds}s`,
    animationDelay: `${offset}s`,
    animationTimingFunction: `steps(${seconds * 3})`,
  }),
  paused: { animationPlayState: "paused" },
  ribbons: {
    display: "block",
    width: "100%",
    height: "100%",
    overflow: "visible",
    opacity: { default: 1, [motion.dark]: 0.55 },
  },
  // Keeps the words legible where the ribbons run behind them.
  shade: {
    position: "absolute",
    inset: 0,
    backgroundImage: `linear-gradient(to top, ${panel} 22%, transparent 62%)`,
  },
  warmFrom: { stopColor: `color-mix(in oklab, ${color.warning} 55%, ${color.mutedForeground})` },
  warmTo: { stopColor: `color-mix(in oklab, ${color.warning} 25%, ${color.mutedForeground})` },
  roseFrom: { stopColor: `color-mix(in oklab, ${color.error} 30%, ${color.mutedForeground})` },
  roseTo: { stopColor: `color-mix(in oklab, ${color.warning} 40%, ${color.mutedForeground})` },
  stoneFrom: { stopColor: color.mutedForeground },
  stoneTo: { stopColor: `color-mix(in oklab, ${color.warning} 20%, ${color.foreground})` },
  strand: { stroke: color.card },
  eyebrow: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: space.base,
    margin: 0,
    color: color.mutedForeground,
    fontSize: text.xs,
    fontWeight: 600,
    letterSpacing: "0.24em",
    textTransform: "uppercase",
  },
  rule: {
    width: 120,
    height: 1,
    backgroundColor: `color-mix(in srgb, ${color.mutedForeground} 50%, transparent)`,
  },
  quote: { position: "relative", display: "flex", flexDirection: "column", gap: space.lg },
  headline: {
    margin: 0,
    fontFamily: font.serif,
    fontSize: "clamp(40px, min(4.6vw, 8vh), 64px)",
    fontWeight: 400,
    lineHeight: 1,
    letterSpacing: "-0.02em",
    textWrap: "balance",
  },
  tagline: {
    maxWidth: 400,
    margin: 0,
    color: color.mutedForeground,
    fontSize: 15,
    lineHeight: "24px",
  },
});

const ribbons = Array.from({ length: 34 }, (_, i) => {
  const y = 150 + i * 13;
  const lift = Math.sin(i * 0.55) * 40;
  return {
    d: `M -80 ${y} C 160 ${y - 210 + lift}, 360 ${y + 170 - i * 3}, 700 ${y - 40 + lift}`,
    width: 2 + ((i * 7) % 11),
    opacity: 0.18 + ((i * 5) % 9) / 14,
    gradient: i < 13 ? "warm" : i < 24 ? "rose" : "stone",
    glows: i % 3 === 0,
    glints: i % 5 === 2,
  };
});
type Ribbon = (typeof ribbons)[number];

const gradients = [
  { id: "warm", from: styles.warmFrom, to: styles.warmTo, drift: { seconds: 23, offset: 0 } },
  { id: "rose", from: styles.roseFrom, to: styles.roseTo, drift: { seconds: 29, offset: -36 } },
  { id: "stone", from: styles.stoneFrom, to: styles.stoneTo, drift: null },
];

const layers = [
  { key: "glow", drift: null, glow: true, lines: ribbons.filter((r) => r.glows) },
  ...gradients.map(({ id, drift }) => ({
    key: id,
    drift,
    glow: false,
    lines: ribbons.filter((r) => r.gradient === id),
  })),
];

const gradientUrl = (id: string) => `url(#sign-in-art-${id})`;

const onFocusChange = (change: () => void) => {
  window.addEventListener("focus", change);
  window.addEventListener("blur", change);
  return () => {
    window.removeEventListener("focus", change);
    window.removeEventListener("blur", change);
  };
};
const windowFocused = () => document.hasFocus();

function Glow({ lines }: { lines: Ribbon[] }) {
  return (
    <g filter="url(#sign-in-art-glow)" opacity="0.5">
      {lines.map((ribbon) => (
        <path
          key={ribbon.d}
          d={ribbon.d}
          fill="none"
          stroke={gradientUrl(ribbon.gradient)}
          strokeWidth={ribbon.width * 4}
        />
      ))}
    </g>
  );
}

function Strands({ lines }: { lines: Ribbon[] }) {
  return (
    <g filter="url(#sign-in-art-soft)">
      {lines.map((ribbon) => (
        <path
          key={ribbon.d}
          d={ribbon.d}
          fill="none"
          stroke={gradientUrl(ribbon.gradient)}
          strokeWidth={ribbon.width}
          strokeLinecap="round"
          opacity={ribbon.opacity}
        />
      ))}
      {lines
        .filter((ribbon) => ribbon.glints)
        .map((ribbon) => (
          <path
            key={ribbon.d}
            d={ribbon.d}
            fill="none"
            strokeWidth={1.2}
            opacity={0.5}
            {...stylex.props(styles.strand)}
          />
        ))}
    </g>
  );
}

function Ribbons() {
  const paused = !useSyncExternalStore(onFocusChange, windowFocused) && styles.paused;
  return (
    <>
      <svg {...stylex.props(styles.defs)}>
        <defs>
          {gradients.map(({ id, from, to }) => (
            <linearGradient key={id} id={`sign-in-art-${id}`} x1="0" y1="0" x2="1" y2="0.3">
              <stop offset="0" {...stylex.props(from)} />
              <stop offset="1" {...stylex.props(to)} />
            </linearGradient>
          ))}
          <filter id="sign-in-art-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="14" />
          </filter>
          <filter id="sign-in-art-soft">
            <feGaussianBlur stdDeviation="1.2" />
          </filter>
        </defs>
      </svg>
      {layers.map((layer) => (
        <div
          key={layer.key}
          {...stylex.props(
            styles.layer,
            layer.drift && [
              styles.drifting,
              styles.drift(layer.drift.seconds, layer.drift.offset),
              paused,
            ],
          )}
        >
          <svg
            viewBox="0 0 600 900"
            preserveAspectRatio="xMidYMid slice"
            {...stylex.props(styles.ribbons)}
          >
            {layer.glow ? <Glow lines={layer.lines} /> : <Strands lines={layer.lines} />}
          </svg>
        </div>
      ))}
    </>
  );
}

/** The gate's left panel. It repeats nothing the form needs, so screen readers skip it. */
export function SignInArt({ hotkey }: { hotkey: Hotkey }) {
  const locale = useLocale();
  return (
    <div aria-hidden="true" {...stylex.props(styles.panel, styles.belowTitlebar(TITLEBAR_HEIGHT))}>
      <Ribbons />
      <div {...stylex.props(styles.shade)} />
      <p {...stylex.props(styles.eyebrow)}>
        Voice
        <span {...stylex.props(styles.rule)} />
      </p>
      <div {...stylex.props(styles.quote)}>
        <h2 {...stylex.props(styles.headline)}>{t(locale, "account.gateHeadline")}</h2>
        <p {...stylex.props(styles.tagline)}>
          {t(locale, "account.gateTagline", { shortcut: hotkeyLabel(hotkey, locale) })}
        </p>
      </div>
    </div>
  );
}
