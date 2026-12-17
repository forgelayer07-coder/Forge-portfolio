/**
 * Plan rule: "ScrollTrigger or a click writes into a plain object, useFrame reads it and mutates three.js
 * objects directly, and React never re-renders per frame."
 *
 * WRITERS (DOM sections): Hero writes hero.progress, How we build writes build.progress, Industries calls
 * selectIndustry(). READERS: the 3D scenes and their posters (components/scenes, components/three) read
 * these every frame. Values are already damped by the writer, so readers use them as-is.
 */
export const sceneState = {
  /** Mouse position across the whole viewport, -1..1 (0,0 = centre). Touch never writes it. */
  pointer: { x: 0, y: 0 },
  /** Damped 0..1 through the pinned hero track. Stays 0 on Lite and Calm (no pin). */
  hero: { progress: 0 },
  /** Damped 0..1 through How we build. Full: scroll. Lite: plays 0→1 once on entry. Calm: 1. */
  build: { progress: 0 },
  /** Selected industry index in content/industries.ts INDUSTRIES. */
  industry: { index: 0 },
};

type IndustryListener = (index: number, animate: boolean) => void;
const industryListeners = new Set<IndustryListener>();

/** Select an industry (Industries tabs, auto-advance). `animate` false = jump without transitions. */
export function selectIndustry(index: number, animate = true) {
  sceneState.industry.index = index;
  industryListeners.forEach((l) => l(index, animate));
}

/** Subscribe to industry changes. Returns an unsubscribe function. */
export function onIndustryChange(fn: IndustryListener): () => void {
  industryListeners.add(fn);
  return () => {
    industryListeners.delete(fn);
  };
}

let pointerWired = false;
/** Install the one window pointer listener that keeps sceneState.pointer current (idempotent). */
export function trackPointer() {
  if (pointerWired || typeof window === "undefined") return;
  pointerWired = true;
  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      sceneState.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      sceneState.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    },
    { passive: true },
  );
}
