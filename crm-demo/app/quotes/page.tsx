import type { Metadata } from "next";
import { QuotesView } from "@/components/views/Quotes";

export const metadata: Metadata = { title: "Quotations" };

export default function Page() {
  return <QuotesView />;
}
