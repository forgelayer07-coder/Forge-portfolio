import type { MetadataRoute } from "next";
import { SOLUTIONS } from "@/content/solutions";
import { DEMOS } from "@/content/demos";
import { absoluteUrl } from "@/lib/seo";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string, priority: number) => ({ url: absoluteUrl(path), changeFrequency: "monthly" as const, priority });
  return [
    page("/", 1),
    ...SOLUTIONS.map((s) => page(`/solutions/${s.slug}/`, 0.9)),
    page("/demos/", 0.7),
    ...DEMOS.map((d) => page(`/work/${d.slug}/`, 0.6)),
    page("/contact/", 0.8),
    page("/privacy/", 0.2),
  ];
}
