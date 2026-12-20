import type { Metadata } from "next";
import { ProductionView } from "@/components/views/erp/Production";

export const metadata: Metadata = { title: "Shop floor" };

export default function Page() {
  return <ProductionView />;
}
