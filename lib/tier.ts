/**
 * Device tiers (plan: lib/device.ts). Pure, no React, safe to import from server components.
 *   full : width >= 1024px, fine pointer, no reduced motion (and WebGL2, checked on the client in lib/useTier.ts)
 *   lite : phones, tablets, touch laptops, desktops without WebGL2
 *   calm : prefers-reduced-motion (always wins)
 * QA override: ?tier=full|lite|calm is remembered in localStorage, ?tier=auto clears it.
 */
export type Tier = "full" | "lite" | "calm";

export const TIER_STORAGE_KEY = "fl-tier";
export const MQ_REDUCE = "(prefers-reduced-motion: reduce)";
export const MQ_DESKTOP = "(min-width: 1024px) and (pointer: fine)";

export const isTier = (v: unknown): v is Tier => v === "full" || v === "lite" || v === "calm";

/** The tier forced through ?tier= / localStorage, if any. */
export function forcedTier(): Tier | null {
  try {
    const v = localStorage.getItem(TIER_STORAGE_KEY);
    return isTier(v) ? v : null;
  } catch {
    return null;
  }
}

/** Tier from media queries only (what the inline head script decides before first paint). */
export function mediaTier(): Tier {
  const forced = forcedTier();
  if (forced) return forced;
  if (matchMedia(MQ_REDUCE).matches) return "calm";
  return matchMedia(MQ_DESKTOP).matches ? "full" : "lite";
}

let webgl2: boolean | null = null;
/** WebGL2 support, probed once (the probe context is released straight away). */
export function hasWebGL2(): boolean {
  if (webgl2 !== null) return webgl2;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    webgl2 = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webgl2 = false;
  }
  return webgl2;
}

/**
 * Inline <head> script: adds html.js and sets html[data-t] before first paint, so CSS can lay out
 * pinned tracks (Full) or plain sections (Lite/Calm) with no flash and no layout shift.
 * Mirrors mediaTier(). The WebGL2 probe is deferred to the client (lib/useTier.ts) so it never blocks paint.
 */
export const TIER_SCRIPT = `(function(){var d=document.documentElement,k='${TIER_STORAGE_KEY}',s=null;d.classList.add('js');try{var q=new URLSearchParams(location.search).get('tier');if(q==='auto')localStorage.removeItem(k);else if(q==='full'||q==='lite'||q==='calm')localStorage.setItem(k,q);s=localStorage.getItem(k)}catch(e){}var t=(s==='full'||s==='lite'||s==='calm')?s:matchMedia('${MQ_REDUCE}').matches?'calm':matchMedia('${MQ_DESKTOP}').matches?'full':'lite';d.setAttribute('data-t',t)})();`;
