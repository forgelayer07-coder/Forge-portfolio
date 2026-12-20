import type { Metadata } from "next";
import { InventoryView } from "@/components/views/erp/Inventory";

export const metadata: Metadata = { title: "Stores" };

export default function Page() {
  return <InventoryView />;
}
