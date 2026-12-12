import { LabCasesScreen } from "@/features/dental-lab/lab-cases-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Orders" };

export default function Page() {
  return <LabCasesScreen />;
}
