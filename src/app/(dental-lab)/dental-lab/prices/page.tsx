import { LabPricesScreen } from "@/features/dental-lab/lab-prices-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Price list" };

export default function Page() {
  return <LabPricesScreen />;
}
