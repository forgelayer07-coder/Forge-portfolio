/**
 * Gear maths (plan: "Gear rules"), shared by the 3D engine, the CSS/SVG posters and the Industries mini engine.
 *  - One tooth size (module m) on every gear. Pitch radius r = n·m/2. Centre distance = r_core + r_gear.
 *    3D uses m = 0.1 world units: core 36T r = 1.8, module 12T r = 0.6, centre distance 2.4.
 *  - Module gears turn the opposite way at core speed × 36/n (12T: 3×, 18T: 2×).
 *  - Phase: every gear is driven from ONE shared angle; meshPhase() puts a tooth of the ring gear into a core gap.
 *  - Neighbouring 12T gears at 60° steps sit 2.4 apart and need 1.4 to clear (18T neighbour: 2.56 vs 1.7).
 * Works in any consistent orientation (SVG y-down or 3D y-up) as long as angles and rotations use the same axes.
 */
export const CORE_TEETH = 36;
export const MODULE_TEETH = 12;
export const HEAVY_TEETH = 18;

export const rad = (deg: number) => (deg * Math.PI) / 180;
export const pitchRadius = (teeth: number, m: number) => (teeth * m) / 2;

/** Rotation offset that meshes an n-tooth gear placed at angle th around a core with coreN teeth at phase corePhi. */
export const meshPhase = (th: number, n: number, coreN = CORE_TEETH, corePhi = 0) =>
  th + Math.PI + (coreN / n) * (th - corePhi) - Math.PI / n;

/** Ring slot angle. SVG (y down): slot 0 at the top, clockwise. 3D plane with y up: same picture. */
export const slotAngleSvg = (i: number) => rad(-90 + i * 60);
export const slotAngleYUp = (i: number) => rad(90 - i * 60);

export interface RingGear {
  i: number;
  /** angle around the core (radians) */
  th: number;
  teeth: number;
  /** pitch radius */
  r: number;
  /** addendum (tip) radius */
  ra: number;
  x: number;
  y: number;
  /** rotation at drive angle 0 */
  phi0: number;
  /** rotation per radian of core drive (negative: opposite direction) */
  ratio: number;
}

/** Place a ring gear meshing with the core. Its rotation at core drive angle `a` is phi0 + ratio·a. */
export function ringGear(i: number, th: number, teeth: number, m: number, coreN = CORE_TEETH): RingGear {
  const r = pitchRadius(teeth, m);
  const d = pitchRadius(coreN, m) + r;
  return { i, th, teeth, r, ra: r + m, x: d * Math.cos(th), y: d * Math.sin(th), phi0: meshPhase(th, teeth, coreN), ratio: -coreN / teeth };
}

/** True when two ring gears never touch (tip circles apart). */
export const gearsClear = (a: RingGear, b: RingGear) => Math.hypot(a.x - b.x, a.y - b.y) > a.ra + b.ra;

/** Tooth profile parameters (same as the prototype): addendum m, dedendum 1.25m, flank and tip fractions of the pitch angle. */
const ROOT = 1.25;
const FLANK = 0.29;
const TIP = 0.15;

/** Outer toothed rim as polygon points [x, y][] (counter-clockwise in math orientation). arcSteps per arc. */
export function gearOutline(n: number, r: number, m: number, arcSteps = 3): Array<[number, number]> {
  const ra = r + m;
  const rf = r - ROOT * m;
  const p = (2 * Math.PI) / n;
  const pts: Array<[number, number]> = [];
  const arc = (rr: number, a0: number, a1: number) => {
    for (let k = 0; k <= arcSteps; k++) {
      const a = a0 + ((a1 - a0) * k) / arcSteps;
      pts.push([rr * Math.cos(a), rr * Math.sin(a)]);
    }
  };
  for (let i = 0; i < n; i++) {
    const a = i * p;
    arc(rf, a - 0.5 * p, a - FLANK * p);
    arc(ra, a - TIP * p, a + TIP * p);
    arc(rf, a + FLANK * p, a + 0.5 * p);
  }
  return pts;
}

/** Bore + lightening holes: first entry is the bore. */
export function gearHoles(n: number, r: number, m: number): Array<{ x: number; y: number; r: number }> {
  const holes = [{ x: 0, y: 0, r: Math.max(r * 0.15, m * 0.9) }];
  const count = n >= 30 ? 6 : n >= 16 ? 5 : 0;
  for (let k = 0; k < count; k++) {
    const a = (k * 2 * Math.PI) / count + Math.PI / count;
    holes.push({ x: r * 0.56 * Math.cos(a), y: r * 0.56 * Math.sin(a), r: r * (n >= 30 ? 0.15 : 0.16) });
  }
  return holes;
}

const f = (v: number) => v.toFixed(2);
const pt = (rr: number, a: number) => `${f(rr * Math.cos(a))} ${f(rr * Math.sin(a))}`;
const circle = (rr: number, cx = 0, cy = 0) =>
  `M${f(cx + rr)} ${f(cy)}A${rr} ${rr} 0 1 0 ${f(cx - rr)} ${f(cy)}A${rr} ${rr} 0 1 0 ${f(cx + rr)} ${f(cy)}Z`;

/** SVG path of a gear (use fill-rule="evenodd"): toothed rim, bore and lightening holes. Identical to the prototype. */
export function gearPath(n: number, r: number, m: number): string {
  const ra = r + m;
  const rf = r - ROOT * m;
  const p = (2 * Math.PI) / n;
  let d = `M${pt(rf, -p / 2)}`;
  for (let i = 0; i < n; i++) {
    const a = i * p;
    d += `A${rf} ${rf} 0 0 1 ${pt(rf, a - FLANK * p)}L${pt(ra, a - TIP * p)}A${ra} ${ra} 0 0 1 ${pt(ra, a + TIP * p)}L${pt(rf, a + FLANK * p)}A${rf} ${rf} 0 0 1 ${pt(rf, a + 0.5 * p)}`;
  }
  d += "Z";
  for (const h of gearHoles(n, r, m)) d += circle(h.r, h.x, h.y);
  return d;
}
