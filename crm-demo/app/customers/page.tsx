import type { Metadata } from "next";
import { CustomersView } from "@/components/views/Customers";

export const metadata: Metadata = { title: "Customers" };

export default function Page() {
  return <CustomersView />;
}
