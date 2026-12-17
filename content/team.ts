/** Team (decision: 3 cards for the 3 founders). PLACEHOLDERS: names, photos and LinkedIn URLs. */
export interface Member {
  role: string;
  /** null until the founder's name is added */
  name: string | null;
  bio: string;
  chips: readonly string[];
  /** public path, e.g. /team/name.webp (null = placeholder art) */
  photo: string | null;
  linkedin: string | null;
}

export const TEAM: readonly Member[] = [
  { role: "Frontend and technical lead", name: null, bio: "Owns the website and product front ends: architecture, design system, motion and 3D.", chips: ["Next.js", "TypeScript", "Tailwind", "GSAP", "Three.js"], photo: null, linkedin: null },
  { role: "Backend and platform engineer", name: null, bio: "Builds the core platform and APIs: data models, workflows, integrations and the demo apps.", chips: ["FastAPI", "PostgreSQL", "REST APIs", "Multi-tenant SaaS"], photo: null, linkedin: null },
  { role: "Product, design and delivery lead", name: null, bio: "Turns client conversations into requirements, designs flows, writes content and runs testing and launch.", chips: ["Requirements", "UX", "Content", "QA", "Delivery"], photo: null, linkedin: null },
];
