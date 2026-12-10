import { rendered } from "./sections.ts";

type Box = { l: number; t: number; r: number; b: number };
type Pt = readonly [number, number];

const MIN_ROW_GAP = 56;

const $ = <T extends Element>(selector: string, root: ParentNode = document) =>
  root.querySelector<T>(selector);
const $$ = (selector: string, root: ParentNode = document) => [
  ...root.querySelectorAll<HTMLElement>(selector),
];

const union = (boxes: Box[]): Box | null =>
  boxes.length === 0
    ? null
    : boxes.reduce((a, b) => ({
        l: Math.min(a.l, b.l),
        t: Math.min(a.t, b.t),
        r: Math.max(a.r, b.r),
        b: Math.max(a.b, b.b),
      }));

function drawThread(svg: SVGSVGElement) {
  const [left, top] = [scrollX, scrollY];
  const pageBox = (rect: DOMRect): Box => ({
    l: rect.left + left,
    t: rect.top + top,
    r: rect.right + left,
    b: rect.bottom + top,
  });
  const textBoxes = (el: Element): Box[] => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return [...range.getClientRects()].map(pageBox);
  };
  const origins = new Map<HTMLElement, Pt>();
  const origin = (el: HTMLElement | null): Pt => {
    if (!el) return [0, 0];
    let at = origins.get(el);
    if (!at) {
      const [l, t] = origin(el.offsetParent as HTMLElement | null);
      at = [l + el.offsetLeft, t + el.offsetTop];
      origins.set(el, at);
    }
    return at;
  };
  const untransformedBox = (el: HTMLElement): Box => {
    const [l, t] = origin(el);
    return { l, t, r: l + el.offsetWidth, b: t + el.offsetHeight };
  };

  const width = document.documentElement.clientWidth;
  const height = document.body.offsetHeight;
  const compact = width < 700;
  const gutter = Math.min(40, Math.max(20, width * 0.04));
  const contentLeft = (width - Math.min(width, 1240)) / 2 + gutter;
  const laneL = Math.max(8, contentLeft * 0.5);
  const laneR = width - laneL;
  const corner = compact ? 26 : 72;
  const amp = compact ? 8 : 18;
  const wavelength = compact ? 48 : 96;
  const sway = Math.min(22, laneL * 0.45);
  const pad = Math.min(14, contentLeft * 0.4);

  const endPill = $<HTMLElement>('[data-m-section="closing"] [data-m-flowbar]');
  const obstacles = [
    ...$$("[data-m-eyebrow], [data-m-lede]").flatMap(textBoxes),
    ...$$('[data-m-section]:not([data-m-section="hero"]) [data-m-title] [data-m-word]').map(
      untransformedBox,
    ),
    ...$$(
      "[data-m-item], [data-m-media], [data-m-chip], [data-m-marquee], [data-m-flowbar], [data-m-cta], [data-m-figure], [data-m-voice], [data-m-app]",
    )
      .filter((el) => el !== endPill)
      .map((el) => pageBox(el.getBoundingClientRect())),
  ].map((box) => ({ l: box.l - pad, t: box.t - pad, r: box.r + pad, b: box.b + pad }));

  const pts: Pt[] = [];
  const at = (): Pt => pts[pts.length - 1] ?? [0, 0];
  const cubic = (p1: Pt, p2: Pt, p3: Pt) => {
    const p0 = at();
    const n = Math.max(4, Math.ceil(Math.hypot(p3[0] - p0[0], p3[1] - p0[1]) / 6));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const u = 1 - t;
      const w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const;
      pts.push([
        w[0] * p0[0] + w[1] * p1[0] + w[2] * p2[0] + w[3] * p3[0],
        w[0] * p0[1] + w[1] * p1[1] + w[2] * p2[1] + w[3] * p3[1],
      ]);
    }
  };
  const descend = (x: number, to: number, swing: number) => {
    const from = at()[1];
    if (to <= from) return;
    const n = Math.max(2, Math.ceil((to - from) / 10));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const y = from + (to - from) * t;
      pts.push([x + swing * Math.sin(((y - from) / 620) * Math.PI * 2) * Math.sin(Math.PI * t), y]);
    }
  };
  const wave = (toX: number, toY: number, waveAmp = amp) => {
    const [x0, y0] = at();
    const n = Math.max(2, Math.ceil(Math.abs(toX - x0) / 5));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = x0 + (toX - x0) * t;
      const envelope = Math.sin(Math.PI * t) ** 0.7 * (0.6 + 0.4 * Math.sin(x / 140 + y0 / 90));
      pts.push([
        x,
        y0 +
          (toY - y0) * t +
          waveAmp * envelope * Math.sin((Math.abs(x - x0) / wavelength) * Math.PI * 2),
      ]);
    }
  };

  const hero = $<SVGSVGElement>("[data-m-wave]");
  if (!hero) return;
  const heroBox = pageBox(hero.getBoundingClientRect());
  const startY = (heroBox.t + heroBox.b) / 2;
  pts.push([heroBox.l + 14, startY]);
  cubic([laneL, startY], [laneL, startY], [laneL, startY + corner]);

  let dir = 1;
  const cross = (cy: number, tilt: number, waveAmp = amp, swing = sway) => {
    const a = dir > 0 ? laneL : laneR;
    const b = dir > 0 ? laneR : laneL;
    descend(a, cy - tilt - corner, dir * swing);
    cubic([a, cy - tilt], [a, cy - tilt], [a + dir * corner, cy - tilt]);
    wave(b - dir * corner, cy + tilt, waveAmp);
    cubic([b, cy + tilt], [b, cy + tilt], [b, cy + tilt + corner]);
    dir = -dir;
  };
  for (const section of $$("[data-m-section]")) {
    const name = section.dataset.mSection;
    if (name === "hero" || name === "closing") continue;
    const words = $$("[data-m-title] [data-m-word]", section).map(untransformedBox);
    const eyebrow = $("[data-m-eyebrow]", section);
    const anchor = union(words.length ? words : eyebrow ? textBoxes(eyebrow) : []);
    if (!anchor) continue;
    const tilt = Math.min(compact ? 14 : 26, (anchor.b - anchor.t) * 0.35);
    if ("mCrossAbove" in section.dataset) {
      // Crossing above the anchor can leave the lane run into it too short to sway without a kink.
      cross((pageBox(section.getBoundingClientRect()).t + anchor.t - pad) / 2, tilt, amp, 0);
    } else cross((anchor.t + anchor.b) / 2, tilt);
    const rows = $$("[data-m-item]", section)
      .map((el) => pageBox(el.getBoundingClientRect()))
      .toSorted((x, y) => x.t - y.t);
    for (let i = 1; i < rows.length; i++) {
      const gap = (rows[i]?.t ?? 0) - (rows[i - 1]?.b ?? 0);
      if (gap >= MIN_ROW_GAP)
        cross((rows[i - 1]?.b ?? 0) + gap / 2, 0, Math.min(amp, gap / 2 - pad - 4));
    }
  }

  if (endPill) {
    const pill = pageBox(endPill.getBoundingClientRect());
    const a = dir > 0 ? laneL : laneR;
    const ey = (pill.t + pill.b) / 2;
    const ex = dir > 0 ? pill.l - 2 : pill.r + 2;
    const room = Math.abs(ex - a) - corner;
    const rho = Math.max(10, Math.min(40, room * 0.22));
    const cx = ex - dir * (rho * 2.2);
    descend(a, ey - corner, dir * sway);
    cubic([a, ey], [a, ey], [a + dir * corner, ey]);
    wave(cx, ey);
    const n = 64;
    for (let i = 1; i <= n; i++) {
      const th = (i / n) * Math.PI * 2;
      pts.push([
        cx + dir * (rho * Math.sin(th) + (th / (Math.PI * 2)) * rho * 0.5),
        ey - rho * (1 - Math.cos(th)),
      ]);
    }
    pts.push([ex, ey]);
  }

  const bucketHeight = 256;
  const obstacleBuckets: Box[][] = [];
  for (const o of obstacles) {
    const last = Math.floor(o.b / bucketHeight);
    for (let i = Math.max(0, Math.floor(o.t / bucketHeight)); i <= last; i++)
      (obstacleBuckets[i] ??= []).push(o);
  }
  const hidden = ([x, y]: Pt) =>
    obstacleBuckets[Math.floor(y / bucketHeight)]?.some(
      (o) => x > o.l && x < o.r && y > o.t && y < o.b,
    ) ?? false;
  let d = "";
  let pen = false;
  for (const p of pts) {
    if (hidden(p)) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    pen = true;
  }

  const bands: Box[] = [];
  for (const band of $$("[data-m-band]").map((el) => pageBox(el.getBoundingClientRect()))) {
    const last = bands[bands.length - 1];
    if (last && band.t <= last.b + 1) last.b = Math.max(last.b, band.b);
    else bands.push({ ...band });
  }
  const firstBand = $("[data-m-band]");
  const r = firstBand ? parseFloat(getComputedStyle(firstBand).borderTopLeftRadius) || 0 : 0;
  const bandPath = bands
    .map(
      ({ t, b }) =>
        `M0 ${t + r}A${r} ${r} 0 0 1 ${r} ${t}H${width - r}A${r} ${r} 0 0 1 ${width} ${t + r}V${b}H0Z`,
    )
    .join("");

  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.innerHTML = `<defs><path id="vt-thread-path" d="${d}"/><mask id="vt-paper" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#fff"/><path d="${bandPath}" fill="#000"/></mask><clipPath id="vt-dark"><path d="${bandPath}"/></clipPath></defs><g class="vt-paper" mask="url(#vt-paper)"><use href="#vt-thread-path" class="vt-halo"/><use href="#vt-thread-path" class="vt-line"/></g><g class="vt-dark" clip-path="url(#vt-dark)"><use href="#vt-thread-path" class="vt-halo"/><use href="#vt-thread-path" class="vt-line"/></g>`;
}

function splitTyped() {
  const typed = $("[data-m-typed]");
  const text = typed?.firstChild;
  if (!typed || !text || text.nodeType !== Node.TEXT_NODE) return;
  const fragment = document.createDocumentFragment();
  let index = 0;
  for (const part of (text.textContent ?? "").split(/(\s+)/)) {
    if (/^\s*$/.test(part)) {
      fragment.append(part);
      continue;
    }
    const word = document.createElement("span");
    word.className = "vt-tw";
    word.style.setProperty("--vt-i", String(index++));
    word.textContent = part;
    fragment.append(word);
  }
  text.replaceWith(fragment);
}

export async function start() {
  if (!CSS.supports("animation-timeline: scroll()")) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const svg = $<SVGSVGElement>(".vt-thread-svg");
  if (!svg) return;
  splitTyped();
  await Promise.all([document.fonts.ready.catch(() => {}), rendered]);
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      drawThread(svg);
    });
  };
  // A new observer reports once straight away, and that report is the first build.
  new ResizeObserver(schedule).observe(document.body);
  addEventListener("resize", schedule, { passive: true });
}
