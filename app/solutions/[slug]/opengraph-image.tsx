import { OG_SIZE, ogCard } from "@/lib/og";
import { SOLUTIONS, solutionBySlug } from "@/content/solutions";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => SOLUTIONS.map((s) => ({ slug: s.slug }));
export const alt = "ForgeLayer solution";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const s = solutionBySlug((await params).slug)!;
  return ogCard(s.name, s.page.title);
}
