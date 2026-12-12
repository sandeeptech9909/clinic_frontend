import { LabDashboardScreen } from "@/features/dental-lab/lab-dashboard-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Dashboard" };

export default function LabDashboardPage() {
  return <LabDashboardScreen />;
}
