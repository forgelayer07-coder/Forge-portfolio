import type { Metadata } from "next";
import { OpsOverview } from "@/components/views/erp/Overview";

export const metadata: Metadata = { title: "Operations" };

export default function Page() {
  return <OpsOverview />;
}
