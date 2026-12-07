const root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;

const TILT =
  "[data-m-section=features] [data-m-card],[data-m-section=speed] article,[data-m-section=privacy] li";
const TRACK = `[data-m-cta],[data-m-stage],${TILT}`;
const PRESS = `${TILT},[data-m-cta],[data-m-chip],[data-m-faq]>summary,[data-m-menu]>summary,[data-m-key]`;
const DEMO = "[data-m-key],[data-m-stage]";
const SHORTCUTS: Record<string, string> = { AltRight: "right ⌥", MetaRight: "right ⌘", Fn: "fn" };
const CHORD_GRACE_MS = 300;
const SWEEP_MS = 900;

const on = <K extends keyof DocumentEventMap>(
  type: K,
  fn: (event: DocumentEventMap[K]) => void,
  capture = false,
) => document.addEventListener(type, fn, { passive: true, capture });
const near = (event: Event, selector: string) =>
  (event.target as Element).closest?.(selector) ?? null;

const signedFraction = (fraction: number) => Math.max(-1, Math.min(1, fraction * 2 - 1)).toFixed(3);

function locate(el: HTMLElement, event: PointerEvent) {
  const box = el.getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  el.style.setProperty("--x", `${x}px`);
  el.style.setProperty("--y", `${y}px`);
  el.style.setProperty("--nx", signedFraction(x / box.width));
  el.style.setProperty("--ny", signedFraction(y / box.height));
  el.style.setProperty("--rs", (Math.hypot(box.width, box.height) / 9).toFixed(1));
}

let holdStart = 0;
let holdKeys: Element[] = [];
let holdTimer = 0;
let heldCode = "";
let armTimer = 0;
let mouseHold = false;

function hold(label: string) {
  clearTimeout(holdTimer);
  holdKeys.forEach((key) => key.removeAttribute("data-m-down"));
  holdKeys = [...document.querySelectorAll("[data-m-key]")].filter(
    (key) => key.textContent?.trim() === label,
  );
  holdKeys.forEach((key) => key.setAttribute("data-m-down", ""));
  root.removeAttribute("data-m-said");
  root.setAttribute("data-m-hold", "");
  holdStart = performance.now();
}

function letGo(said: boolean) {
  if (!root.hasAttribute("data-m-hold")) return;
  clearTimeout(holdTimer);
  const end = () => {
    root.removeAttribute("data-m-hold");
    holdKeys.forEach((key) => key.removeAttribute("data-m-down"));
    if (!said) return;
    root.setAttribute("data-m-said", "");
    holdTimer = window.setTimeout(() => root.removeAttribute("data-m-said"), 1600);
  };
  holdTimer = window.setTimeout(
    end,
    said ? Math.max(0, holdStart + SWEEP_MS - performance.now()) : 0,
  );
}

const label = (el: Element) => (el.matches("[data-m-key]") ? (el.textContent?.trim() ?? "") : "fn");

on("keydown", (event) => {
  if (event.key === "Enter") near(event, "[data-m-cta]")?.setAttribute("data-m-down", "");
  if (event.repeat) return;
  const shortcut = SHORTCUTS[event.code] ?? SHORTCUTS[event.key];
  if (shortcut && !heldCode) {
    heldCode = event.code || event.key;
    armTimer = window.setTimeout(() => hold(shortcut), CHORD_GRACE_MS);
  } else if (heldCode) {
    heldCode = "";
    clearTimeout(armTimer);
    letGo(false);
  }
});

on("keyup", (event) => {
  document
    .querySelectorAll("[data-m-cta][data-m-down]")
    .forEach((el) => el.removeAttribute("data-m-down"));
  if (heldCode && (event.code || event.key) === heldCode) {
    heldCode = "";
    clearTimeout(armTimer);
    letGo(true);
  }
});

addEventListener("blur", () => {
  heldCode = "";
  clearTimeout(armTimer);
  mouseHold = false;
  letGo(false);
});

let pressed: HTMLElement | null = null;
let flip = false;
let lastPointer = "";

on("pointerdown", (event) => {
  lastPointer = event.pointerType;
  pressed = near(event, PRESS) as HTMLElement | null;
  if (pressed) {
    locate(pressed, event);
    pressed.setAttribute("data-m-press", "");
    if (!calm) {
      flip = !flip;
      pressed.setAttribute("data-m-rip", flip ? "a" : "b");
    }
  }
  const demo = event.pointerType === "mouse" && event.button === 0 ? near(event, DEMO) : null;
  if (demo) {
    mouseHold = true;
    hold(label(demo));
  }
});

const release = () => {
  pressed?.removeAttribute("data-m-press");
  pressed = null;
  if (mouseHold) letGo(true);
  mouseHold = false;
};
on("pointerup", release);
on("pointercancel", release);

// Touch and pen tap the demo with click, which never fires for a scroll that started on the stage.
on("click", (event) => {
  const demo = lastPointer !== "mouse" ? near(event, DEMO) : null;
  if (!demo) return;
  hold(label(demo));
  letGo(true);
});

const underlineSide = (event: PointerEvent) => {
  const link = event.target as HTMLElement;
  if (!link.matches?.("[data-m-link]")) return;
  const box = link.getBoundingClientRect();
  link.style.setProperty("--o", event.clientX < box.left + box.width / 2 ? "left" : "right");
};
on("pointerenter", underlineSide, true);
on("pointerleave", underlineSide, true);

if (fine && !calm) {
  let tracked: HTMLElement | null = null;
  let pending: PointerEvent | null = null;
  let last = { x: 0, y: 0, t: 0 };
  let level = 0;
  let stage: HTMLElement | null = null;

  const leave = () => {
    if (!tracked) return;
    tracked.removeAttribute("data-m-on");
    tracked
      .querySelectorAll("[data-m-near]")
      .forEach((word) => word.removeAttribute("data-m-near"));
    tracked = null;
  };

  const decay = () => {
    level = level < 0.02 ? 0 : level * 0.9;
    stage?.style.setProperty("--lvl", level.toFixed(3));
    if (level) requestAnimationFrame(decay);
  };

  const frame = () => {
    const event = pending!;
    pending = null;
    const el = near(event, TRACK) as HTMLElement | null;
    if (el !== tracked) {
      leave();
      tracked = el;
      el?.setAttribute("data-m-on", "");
      last = { x: event.clientX, y: event.clientY, t: event.timeStamp };
    }
    if (!el) return;
    locate(el, event);
    if (!el.matches("[data-m-stage]")) return;

    const words = [...el.querySelectorAll("[data-m-spoken]")];
    const boxes = words.map((word) => word.getBoundingClientRect());
    words.forEach((word, i) => {
      const box = boxes[i]!;
      const distance = Math.hypot(
        box.x + box.width / 2 - event.clientX,
        box.y + box.height / 2 - event.clientY,
      );
      word.toggleAttribute("data-m-near", distance < 90);
    });

    const speed =
      Math.hypot(event.clientX - last.x, event.clientY - last.y) /
      Math.max(8, event.timeStamp - last.t);
    last = { x: event.clientX, y: event.clientY, t: event.timeStamp };
    const kick = !level;
    level = Math.max(level, Math.min(1, speed / 2.2));
    stage = el;
    if (kick && level) requestAnimationFrame(decay);
  };

  on("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    if (!pending) requestAnimationFrame(frame);
    pending = event;
  });
  on("pointerout", (event) => {
    if (!event.relatedTarget) leave();
  });
}
