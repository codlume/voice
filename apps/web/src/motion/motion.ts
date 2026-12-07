// Prototype switch for the scroll-animation bakeoff: ?anim=a|b|c picks a scroll direction and
// ?micro=1 adds the micro-interaction layer. Throwaway; the chosen direction gets a real build.
export const animVariants = ["a", "b", "c"] as const;
export type AnimVariant = (typeof animVariants)[number];
export type Motion = { readonly anim: AnimVariant | null; readonly micro: boolean };

export const noMotion: Motion = { anim: null, micro: false };

const isAnim = (value: string | null): value is AnimVariant =>
  animVariants.some((variant) => variant === value);

export function parseMotion(params: URLSearchParams): Motion {
  const anim = params.get("anim");
  return { anim: isAnim(anim) ? anim : null, micro: params.get("micro") === "1" };
}

export const motionOf = (locals: App.Locals): Motion => locals.motion ?? noMotion;

// B and C animate headlines word by word. A does not, and the two spans per word are layout work
// on every section, so only those variants get split headlines.
export const splitsHeadlines = ({ anim }: Motion): boolean => anim === "b" || anim === "c";

// "/#faq" would reload the page without the switch, so prototype pages link within the page.
export const sameDocument = (motion: Motion, href: string): string =>
  (motion.anim || motion.micro) && href.startsWith("/#") ? href.slice(1) : href;

export function motionHref(motion: Motion): string {
  const params = new URLSearchParams();
  if (motion.anim) params.set("anim", motion.anim);
  if (motion.micro) params.set("micro", "1");
  const query = params.toString();
  return query ? `/?${query}` : "/";
}
