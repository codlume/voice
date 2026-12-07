// One-shot reveals for browsers without scroll timelines (Firefox). Supported browsers and reduced
// motion skip this entirely; CSS owns the motion there.
const motionOk = matchMedia("(prefers-reduced-motion: no-preference)").matches;
if (motionOk && !CSS.supports("animation-timeline: view()")) {
  document.documentElement.classList.add("c-io");
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute("data-c-in", "");
        io.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  const selector =
    "[data-m-word], [data-m-item], [data-m-chip], [data-m-figure], [data-m-wordmark], [data-m-lede]";
  for (const element of document.querySelectorAll(selector)) io.observe(element);
}
