import type { Metadata } from "next";
import { ProductsView } from "@/components/views/Products";

export const metadata: Metadata = { title: "Products" };

export default function Page() {
  return <ProductsView />;
}
