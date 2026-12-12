import { LabNewCaseScreen } from "@/features/dental-lab/lab-new-case-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "New order" };

export default function Page() {
  return <LabNewCaseScreen />;
}
