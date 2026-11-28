"use client";

import { RoleGate } from "@/components/shell/role-gate";
import { BillingScreen } from "@/features/care/billing-screen";

export default function Page() {
  return (
    <RoleGate allow={["owner", "doctor"]} permission="billing">
      <BillingScreen />
    </RoleGate>
  );
}
