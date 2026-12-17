import Link from "next/link";

/** The hexagon mark: outline hexagon, two lime chevrons (the stacked layers) and the lime core dot. */
export function BrandMark({ className = "mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M16 2 28 9v14l-12 7-12-7V9z" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M9 13.5 16 9.5l7 4M9 18.5l7 4 7-4" fill="none" stroke="var(--signal)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="16" cy="16" r="2.2" fill="var(--signal)" />
    </svg>
  );
}

/**
 * Logo link (mark + wordmark). Hash links stay plain anchors so the motion provider can scroll them
 * smoothly (next/link would handle the hash itself and jump).
 */
export function Brand({ href = "/" }: { href?: string }) {
  const inner = (
    <>
      <BrandMark />
      <span>ForgeLayer</span>
    </>
  );
  return href.includes("#") ? (
    <a className="brand" href={href} aria-label="ForgeLayer home">
      {inner}
    </a>
  ) : (
    <Link className="brand" href={href} aria-label="ForgeLayer home">
      {inner}
    </Link>
  );
}
