import { LabSearchScreen } from "@/features/dental-lab/lab-search-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Search orders" };

export default function Page() {
  return <LabSearchScreen />;
}
