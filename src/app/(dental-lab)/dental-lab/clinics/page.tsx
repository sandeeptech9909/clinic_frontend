import { LabClientsScreen } from "@/features/dental-lab/lab-clients-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Clinics" };

export default function Page() {
  return <LabClientsScreen />;
}
