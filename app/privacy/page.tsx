import { PageHero } from "@/components/pages/PageHero";
import { site } from "@/content/site";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Privacy and terms",
  description: "How the ForgeLayer website handles your enquiry, what analytics we use, and the terms for using this site and its concept demos.",
  path: "/privacy/",
});

/** DRAFT: have this reviewed before launch (README "Before launch"). */
export default function PrivacyPage() {
  return (
    <main id="main" className="page">
      <PageHero
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Privacy", path: "/privacy/" },
        ]}
        label="Privacy and terms"
        title="Plain-language privacy"
        lead={`Last updated ${site.year}. Short and specific: what we collect when you contact us, why, and what we never do with it.`}
      />
      <section className="section page-sec">
        <div className="wrap prose">
          <h2>What we collect</h2>
          <p>When you send the enquiry form we receive your name, company, phone number, industry and message, plus the page you sent it from. It reaches us by email; the website itself keeps no copy.</p>
          <p>If you message us on WhatsApp, call or email, we receive what you send through that service, under its own privacy terms.</p>
          <h2>Why we use it</h2>
          <p>Only to reply to your enquiry and, if you go ahead, to plan and deliver your project. We do not sell or share it, and we do not add you to a mailing list.</p>
          <h2>Analytics and cookies</h2>
          <p>We use privacy-friendly, cookie-free visit counts to see which pages are useful. The site sets no tracking or advertising cookies. One optional setting, the motion level used for testing, is kept in your browser’s local storage.</p>
          <h2>How long we keep it</h2>
          <p>Enquiries are kept while we are talking with you and for up to 24 months after, then deleted. Ask us at any time to see, correct or delete what we hold.</p>
          <h2>Contact</h2>
          <p>
            Write to <a href={`mailto:${site.email}`}>{site.email}</a> for any privacy request. ForgeLayer, {site.location}, India.
          </p>
          <h2 id="terms">Terms of use</h2>
          <p>This website describes our services. Concept demos run on fictional sample data, are provided as they are, and are not a contract or a promise of results. Do not enter real or confidential data into a demo.</p>
          <p>The content, design and code of this site belong to ForgeLayer. Names of other products mentioned (for example Tally or WhatsApp) belong to their owners and are used only to describe integrations.</p>
        </div>
      </section>
    </main>
  );
}
