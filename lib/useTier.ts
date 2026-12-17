import { useSyncExternalStore } from "react";
import { MQ_DESKTOP, MQ_REDUCE, forcedTier, hasWebGL2, mediaTier, type Tier } from "./tier";

/**
 * Client tier store. The head script already set html[data-t] from media queries; here we add the
 * WebGL2 rule (a desktop without WebGL2 is Lite, per the plan) and follow media-query changes.
 * Every change is written to html[data-t] (CSS reads it) and broadcast to subscribers.
 */
let current: Tier | null = null;
let wired = false;
const listeners = new Set<() => void>();

function compute(): Tier {
  const t = mediaTier();
  if (t === "full" && !forcedTier() && !hasWebGL2()) return "lite";
  return t;
}

function write(t: Tier) {
  if (document.documentElement.getAttribute("data-t") !== t) document.documentElement.setAttribute("data-t", t);
}

function update() {
  const t = compute();
  if (t === current) return;
  current = t;
  write(t);
  listeners.forEach((l) => l());
}

function wire() {
  if (wired) return;
  wired = true;
  matchMedia(MQ_REDUCE).addEventListener("change", update);
  matchMedia(MQ_DESKTOP).addEventListener("change", update);
}

/** Current tier (client only). */
export function getTier(): Tier {
  if (current === null) {
    current = compute();
    write(current);
  }
  return current;
}

export function subscribeTier(cb: () => void): () => void {
  wire();
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** React hook: null during SSR and hydration, then 'full' | 'lite' | 'calm'. Re-renders only when the tier changes. */
export function useTier(): Tier | null {
  return useSyncExternalStore(subscribeTier, getTier, () => null);
}
