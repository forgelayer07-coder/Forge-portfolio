import type { Metadata } from "next";
import { OrdersView } from "@/components/views/erp/Orders";

export const metadata: Metadata = { title: "Sales orders" };

export default function Page() {
  return <OrdersView />;
}
