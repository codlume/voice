// Home sections skip rendering until they near the viewport, which keeps the first frame cheap but leaves
// placeholder heights below it. After load, render each section for real, one per task, so smooth-scrolling
// nav links aim at real positions and the thread measures the real layout.
const render = (section: HTMLElement) => {
  section.style.contentVisibility = "visible";
};
const layOutNow = (section: HTMLElement) => section.offsetHeight;

export const rendered = new Promise<void>((resolve) => {
  const sections = [...document.querySelectorAll<HTMLElement>("[data-m-section]")];
  // A deep link like /#faq scrolls while the page loads, so it needs every real height straight away.
  if (location.hash) {
    sections.forEach(render);
    return resolve();
  }
  const next = () => {
    const section = sections.shift();
    if (!section) return resolve();
    render(section);
    layOutNow(section);
    setTimeout(next);
  };
  if (document.readyState === "complete") setTimeout(next);
  else addEventListener("load", () => setTimeout(next), { once: true });
});
