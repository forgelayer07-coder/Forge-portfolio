/** Small motion maths shared by every section and scene (ported from the v3 prototype). */
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Frame-rate independent smoothing towards a target. lambda ~ 1/time-constant. */
export const damp = (a: number, b: number, lambda: number, dt: number) => lerp(a, b, 1 - Math.exp(-lambda * dt));
/** 0..1 position of p inside [a, b]. */
export const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** Damping constants used by the prototype (per second). */
export const DAMP = { hero: 7, pinned: 5, pointer: 4 } as const;

/** Hero, pinned 180vh: 0–60% the module gears lift apart, 60–100% they come back and mesh. Returns 0 (meshed) .. 1 (apart). */
export const heroExplode = (p: number) => easeInOut(p < 0.6 ? p / 0.6 : clamp(1 - (p - 0.6) / 0.4));
/** Gear train speed multiplier while apart (plan: slows to 25%). */
export const heroSpeed = (explode: number) => lerp(1, 0.25, explode);
/** Base drive speed of the core gear, radians per second. */
export const DRIVE_SPEED = 0.32;

/** How we build, pinned 200vh: plates land at 0–30%, 30–60%, 60–85%; 85–100% lock, settle, rise to the top view. */
export const PLATE_WINDOWS = [
  [0, 0.3],
  [0.3, 0.6],
  [0.6, 0.85],
] as const;
export const plateLanded = (p: number, i: number) => easeOut(seg(p, PLATE_WINDOWS[i][0], PLATE_WINDOWS[i][1]));
/** Settle (easeOutBack, 85–97%), top view (85/87–100%), logo reveal (90–100%), final line (86–98%). */
export const plateSettle = (p: number) => easeOutBack(seg(p, 0.85, 0.97));
export const plateTopView = (p: number) => easeInOut(seg(p, 0.87, 1));
export const plateLogo = (p: number) => easeOut(seg(p, 0.9, 1));
export const plateFinalLine = (p: number) => easeOut(seg(p, 0.86, 0.98));

/** Tiny rAF tween for the Lite tier (no GSAP there): calls fn(0..1) over `ms`, linear unless an ease is given. Returns cancel. */
export function tween(ms: number, fn: (t: number) => void, ease: (t: number) => number = (t) => t): () => void {
  const t0 = performance.now();
  let raf = requestAnimationFrame(function step(now) {
    const t = clamp((now - t0) / ms);
    fn(ease(t));
    if (t < 1) raf = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(raf);
}
