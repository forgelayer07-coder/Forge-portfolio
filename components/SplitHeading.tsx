import type { CSSProperties } from "react";

type Props = {
  /** Heading level (plan bug fix: the plan's SplitHeading always rendered an h1). */
  as?: "h1" | "h2" | "h3";
  text: string;
  id?: string;
  className?: string;
  /** Words (exact, including punctuation) wrapped in <span class="hl"> (lime), e.g. ["connected."] */
  highlight?: readonly string[];
  /**
   * "display": the hero h1. Words sit in .split and rise in on the Full tier only; on Lite/Calm the headline
   * shows at once (protects LCP). "h2" (default): words rise with a small rotation on Full, fade on Lite.
   */
  variant?: "display" | "h2";
};

/**
 * Split-word heading, rendered on the server (no layout shift, works without JS). The accessible name is the
 * plain sentence (aria-label); the word spans are aria-hidden. MotionProvider adds `.in` when it scrolls into view
 * (top 85%), which plays the CSS transition in styles/site.css (".split", ".h2[data-split]").
 */
export function SplitHeading({ as = "h2", text, id, className, highlight = [], variant = "h2" }: Props) {
  const Tag = as;
  const words = text.trim().split(/\s+/);
  const inner = words.map((w, i) => (
    <span key={i}>
      <span className="w">
        <span style={{ "--i": i } as CSSProperties} className={highlight.includes(w) ? "hl" : undefined}>
          {w}
        </span>
      </span>
      {i < words.length - 1 ? " " : null}
    </span>
  ));
  if (variant === "display") {
    return (
      <Tag id={id} className={className} aria-label={text}>
        <span className="split" aria-hidden="true">
          {inner}
        </span>
      </Tag>
    );
  }
  return (
    <Tag id={id} className={className} aria-label={text} data-split="">
      <span aria-hidden="true">{inner}</span>
    </Tag>
  );
}
