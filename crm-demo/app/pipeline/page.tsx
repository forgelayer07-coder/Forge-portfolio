import type { Metadata } from "next";
import { PipelineView } from "@/components/views/Pipeline";

export const metadata: Metadata = { title: "Pipeline" };

export default function Page() {
  return <PipelineView />;
}
