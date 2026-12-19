import type { Metadata } from "next";
import { ApprovalsView } from "@/components/views/Approvals";

export const metadata: Metadata = { title: "Approvals" };

export default function Page() {
  return <ApprovalsView />;
}
