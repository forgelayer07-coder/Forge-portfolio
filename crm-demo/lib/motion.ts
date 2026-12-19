/**
 * Motion tokens (UI plan: instant 100, quick 160, base 220, slow 320 ms; exits 0.7×).
 * Transform and opacity only. MotionConfig reducedMotion="user" turns movement off for people who ask for that.
 */
export const DUR = { instant: 0.1, quick: 0.16, base: 0.22, slow: 0.32 } as const;
export const EASE_OUT = [0.2, 0.8, 0.2, 1] as const;

export const spring = { type: "spring", stiffness: 520, damping: 40, mass: 0.8 } as const;
export const springSoft = { type: "spring", stiffness: 300, damping: 32 } as const;
export const springPop = { type: "spring", stiffness: 700, damping: 30 } as const;

/** Page content: rise in, children staggered */
export const pageIn = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: DUR.slow, ease: EASE_OUT, staggerChildren: 0.035 } },
} as const;

export const itemIn = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: DUR.slow, ease: EASE_OUT } },
} as const;

export const shake = { x: [0, -7, 7, -5, 5, -2, 0], transition: { duration: 0.42 } } as const;

/** itemIn with a per-index delay, for lists and tile rows */
export const stagger = (i: number, step = 0.04) =>
  ({
    initial: itemIn.initial,
    animate: { ...itemIn.animate, transition: { ...itemIn.animate.transition, delay: Math.min(i, 12) * step } },
  }) as const;
