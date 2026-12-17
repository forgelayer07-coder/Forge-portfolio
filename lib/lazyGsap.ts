/**
 * GSAP + ScrollTrigger load only on the Full tier (desktop pins, Lenis, the 3D loop), so phones never download
 * them (plan budget: < 150 KB JS on first load). Lite uses lib/motion tween() instead.
 */
export type GsapKit = typeof import("./gsap");

let kit: Promise<GsapKit> | null = null;
export const loadGsap = () => (kit ??= import("./gsap"));

/** Run `setup` once GSAP is loaded. Returns a cleanup that also cancels a setup still waiting for the chunk. */
export function withGsap(setup: (k: GsapKit) => (() => void) | void): () => void {
  let dead = false;
  let undo: (() => void) | void;
  loadGsap().then((k) => {
    if (!dead) undo = setup(k);
  });
  return () => {
    dead = true;
    undo?.();
  };
}
