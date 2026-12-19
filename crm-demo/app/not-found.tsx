import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
      <p className="font-mono text-[13px] text-muted">404</p>
      <h1 className="display mt-2 text-[24px] font-semibold text-ink">This page isn&apos;t part of the demo</h1>
      <p className="mt-2 text-[13.5px] text-muted">The link may be old, or the page was moved.</p>
      <Link href="/" className="mt-5 inline-flex h-9 items-center rounded-[10px] bg-brand px-4 text-[13.5px] font-medium text-on-brand">
        Go to the dashboard
      </Link>
    </div>
  );
}
