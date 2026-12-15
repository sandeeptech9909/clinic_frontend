import { RoleGate } from "@/components/shell/role-gate";
import { LabInvoicesScreen } from "@/features/dental-lab/lab-invoices-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Invoices" };

export default function Page() {
  return (
    <RoleGate allow={["owner","receptionist"]}>
      <LabInvoicesScreen />
    </RoleGate>
  );
}
