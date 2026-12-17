import type { CSSProperties } from "react";
import { PageHero } from "@/components/pages/PageHero";
import { Contact } from "@/components/sections/Contact";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Contact",
  description: "Talk to ForgeLayer in Coimbatore about ERP, CRM, SaaS or custom software. Message us on WhatsApp, call, email or book a visit.",
  path: "/contact/",
});

const NEXT = [
  { t: "We reply within one working day", d: "On WhatsApp or a call, whichever you prefer, to understand the business and the people involved." },
  { t: "We walk one process with you", d: "At your office or on a call: where data is typed twice, who waits for whom, what the owner cannot see." },
  { t: "You get a written plan", d: "What we would build first, which core modules it uses, the timeline and the cost. No obligation." },
];

export default function ContactPage() {
  return (
    <main id="main" className="page">
      <PageHero
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Contact", path: "/contact/" },
        ]}
        label="Contact"
        title="Let’s look at how your business runs today"
        lead="Tell us about one process that slows you down. We’ll map it with you and show what it looks like connected."
      >
        <ol className="next-steps">
          {NEXT.map((n, i) => (
            <li key={n.t} data-reveal="" style={{ "--i": i } as CSSProperties}>
              <b>{String(i + 1).padStart(2, "0")}</b>
              <span>
                <strong>{n.t}</strong>
                {n.d}
              </span>
            </li>
          ))}
        </ol>
      </PageHero>
      <Contact />
    </main>
  );
}
