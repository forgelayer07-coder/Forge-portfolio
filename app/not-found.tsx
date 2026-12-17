import Link from "next/link";
import { SOLUTIONS } from "@/content/solutions";

export const metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main id="main" className="page nf">
      <div className="wrap">
        <p className="label">404</p>
        <h1 className="h2 page-h1">This page is not connected to anything.</h1>
        <p className="lead">The link may be old or mistyped. Try one of these instead.</p>
        <div className="cta-row">
          <Link className="btn btn-signal" href="/">
            Go to the homepage
          </Link>
          <Link className="btn btn-ghost" href="/contact/">
            Contact us
          </Link>
        </div>
        <ul className="fit-chips">
          {SOLUTIONS.map((s) => (
            <li key={s.slug}>
              <Link href={`/solutions/${s.slug}/`}>{s.name}</Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
