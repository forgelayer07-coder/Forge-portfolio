import type { Metadata } from "next";
import { PurchaseView } from "@/components/views/erp/Purchase";

export const metadata: Metadata = { title: "Purchase" };

export default function Page() {
  return <PurchaseView />;
}
