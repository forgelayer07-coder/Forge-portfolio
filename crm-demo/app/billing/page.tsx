import type { Metadata } from "next";
import { BillingView } from "@/components/views/erp/Billing";

export const metadata: Metadata = { title: "Billing" };

export default function Page() {
  return <BillingView />;
}
