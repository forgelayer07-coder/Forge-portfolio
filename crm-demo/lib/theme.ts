/** Theme: light by default, dark on request. Applied before first paint by THEME_SCRIPT to avoid a flash. */
export type Theme = "light" | "dark";
export const THEME_KEY = "forgelayer-crm-theme";

export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t==='dark'){document.documentElement.dataset.theme='dark';}}catch(e){}})();`;

export function readTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function set(t: Theme) {
  const el = document.documentElement;
  if (t === "dark") el.dataset.theme = "dark";
  else delete el.dataset.theme;
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {
    /* private mode: the theme just won't persist */
  }
  window.dispatchEvent(new Event("themechange"));
}

/** Cross-fades with the View Transitions API where available (and motion is allowed). */
export function applyTheme(t: Theme) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (doc.startViewTransition && !calm) doc.startViewTransition(() => set(t));
  else set(t);
}

export function subscribeTheme(cb: () => void) {
  window.addEventListener("themechange", cb);
  return () => window.removeEventListener("themechange", cb);
}
