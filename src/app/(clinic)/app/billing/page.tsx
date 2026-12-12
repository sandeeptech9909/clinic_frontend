import { RoleGate } from "@/components/shell/role-gate";
import { BillingScreen } from "@/features/care/billing-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Billing" };

export default function Page() {
  return (
    <RoleGate allow={["owner", "doctor"]} permission="billing">
      <BillingScreen />
    </RoleGate>
  );
}
