import { OG_SIZE, ogCard } from "@/lib/og";

export const dynamic = "force-static";
export const alt = "ForgeLayer: ERP, CRM, SaaS and custom software. Your business, connected.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogCard("Software studio", "ERP, CRM, SaaS and custom software on one connected core");
}
