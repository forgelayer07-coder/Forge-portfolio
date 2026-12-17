import type Lenis from "lenis";

/** Holder for the single Lenis instance (created by MotionProvider on the Full tier only). */
let lenis: Lenis | null = null;
export const setLenis = (l: Lenis | null) => {
  lenis = l;
};
export const getLenis = () => lenis;

/** Move keyboard / screen-reader focus to a target without scrolling again. */
export function focusTarget(el: HTMLElement) {
  if (!el.hasAttribute("tabindex") && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.setAttribute("tabindex", "-1");
  el.focus({ preventScroll: true });
}

/**
 * Scroll to an element, then focus it. Smooth through Lenis on Full; native otherwise
 * (instant when the user prefers reduced motion). `immediate` jumps (used by "Skip animation").
 */
export function scrollToElement(el: HTMLElement, opts: { immediate?: boolean; offset?: number } = {}) {
  const offset = opts.offset ?? (el.id === "top" ? 0 : -8);
  if (lenis) {
    lenis.scrollTo(el, { offset, immediate: !!opts.immediate, force: true, onComplete: () => focusTarget(el) });
    if (opts.immediate) focusTarget(el);
    return;
  }
  const top = el.getBoundingClientRect().top + window.scrollY + offset;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top, behavior: opts.immediate || reduce ? "auto" : "smooth" });
  focusTarget(el);
}
