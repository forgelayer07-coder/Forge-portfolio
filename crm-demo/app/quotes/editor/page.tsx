import type { Metadata } from "next";
import { Suspense } from "react";
import { QuoteEditorView } from "@/components/views/QuoteEditor";

export const metadata: Metadata = { title: "Quotation" };

// the quote id comes from ?id=, read on the client (static export has no server)
export default function Page() {
  return (
    <Suspense fallback={null}>
      <QuoteEditorView />
    </Suspense>
  );
}
