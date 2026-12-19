import type { Metadata } from "next";
import { LeadsView } from "@/components/views/Leads";

export const metadata: Metadata = { title: "Enquiries" };

export default function Page() {
  return <LeadsView />;
}
