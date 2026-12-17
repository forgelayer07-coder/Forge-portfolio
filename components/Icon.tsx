import { ICONS, type IconName } from "@/content/icons";

/**
 * Inline SVG icon from content/icons.ts (trusted constants). `draw` adds pathLength="1" to every shape so CSS
 * can draw it on with stroke-dashoffset (see .sol svg in styles/site.css).
 */
export function Icon({ name, className, draw = false }: { name: IconName; className?: string; draw?: boolean }) {
  const { vb, body } = ICONS[name];
  const html = draw ? body.replace(/<(path|circle|rect|polyline|line)\s/g, '<$1 pathLength="1" ') : body;
  return <svg viewBox={vb} className={className} aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: html }} />;
}
