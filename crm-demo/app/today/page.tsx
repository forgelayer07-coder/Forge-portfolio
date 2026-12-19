import type { Metadata } from "next";
import { TodayView } from "@/components/views/Today";

export const metadata: Metadata = { title: "Today" };

export default function Page() {
  return <TodayView />;
}
