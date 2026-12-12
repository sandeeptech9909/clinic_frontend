import { LabCasesScreen } from "@/features/dental-lab/lab-cases-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Cases" };

export default function Page() {
  return <LabCasesScreen />;
}
