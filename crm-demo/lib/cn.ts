import { extendTailwindMerge } from "tailwind-merge";

/** tailwind-merge, taught this app's custom theme values so they conflict correctly (shadow-card vs shadow-lift). */
const merge = extendTailwindMerge({
  extend: {
    theme: { shadow: ["xs", "card", "lift", "pop", "brand"] },
  },
});

/** Join class names, skipping falsy values; a later Tailwind class wins over a conflicting earlier one (h-8 over h-9). */
export function cn(...xs: (string | false | null | undefined | 0)[]): string {
  return merge(xs.filter(Boolean).join(" "));
}
