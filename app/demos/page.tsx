import { PageHero } from "@/components/pages/PageHero";
import { Demos } from "@/components/sections/Demos";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Concept demo lab",
  description: "Click through working concept demos on fictional sample data: a CRM and sales pipeline, inventory and orders, and production tracking, all on one shared database.",
  path: "/demos/",
});

export default function DemosPage() {
  return (
    <main id="main" className="page">
      <PageHero
        crumbs={[
          { name: "Home", path: "/" },
          { name: "Demo lab", path: "/demos/" },
        ]}
        label="Demo lab"
        title="Working software you can click through"
        lead="Three concept demos on one shared sample database, each with a guest login and a short guided tour. No real customer data, and nothing borrowed from anyone else’s systems."
      />
      <Demos />
    </main>
  );
}
