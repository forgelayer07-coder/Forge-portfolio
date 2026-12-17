import type { Metadata } from "next";
import { site } from "@/content/site";
import { pageMetadata, localBusinessJsonLd } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { Hero } from "@/components/sections/Hero";
import { Problem } from "@/components/sections/Problem";
import { Connected } from "@/components/sections/Connected";
import { Solutions } from "@/components/sections/Solutions";
import { Industries } from "@/components/sections/Industries";
import { HowWeBuild } from "@/components/sections/HowWeBuild";
import { Demos } from "@/components/sections/Demos";
import { Approach } from "@/components/sections/Approach";
import { Team } from "@/components/sections/Team";
import { Contact } from "@/components/sections/Contact";

export const metadata: Metadata = {
  ...pageMetadata({ description: site.description, path: "/" }),
  title: { absolute: `${site.name} · ${site.tagline}` },
};

/** Homepage: ten sections telling one story (separate departments → one connected system, configured per business). */
export default function HomePage() {
  return (
    <>
      <main id="main">
        <Hero />
        <Problem />
        <Connected />
        <Solutions />
        <Industries />
        <HowWeBuild />
        <Demos />
        <Approach />
        <Team />
        <Contact />
      </main>
      <JsonLd data={localBusinessJsonLd()} />
    </>
  );
}
