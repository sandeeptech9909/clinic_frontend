"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { LabDashboard } from "@/features/lab/lab-dashboard";
import { useQuery } from "@tanstack/react-query";
import { DashboardScreen } from "./dashboard-screen";

/** A lab's first screen is about samples and collectors; a clinic's about the doctors' queues. */
export function HomeScreen() {
  const session = useQuery(sessionQuery);
  if (session.data?.clinic?.kind === "lab" && session.data.role !== "doctor") return <LabDashboard />;
  return <DashboardScreen />;
}
