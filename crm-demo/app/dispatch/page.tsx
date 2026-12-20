import type { Metadata } from "next";
import { DispatchView } from "@/components/views/erp/Dispatch";

export const metadata: Metadata = { title: "Dispatch" };

export default function Page() {
  return <DispatchView />;
}
