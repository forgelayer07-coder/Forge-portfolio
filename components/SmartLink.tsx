import Link from "next/link";
import type { ReactNode } from "react";

/** Hash links stay plain anchors (MotionProvider scrolls them smoothly); page links use next/link. */
export function SmartLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return href.includes("#") ? (
    <a href={href} className={className}>
      {children}
    </a>
  ) : (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
