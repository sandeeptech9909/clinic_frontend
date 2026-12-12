import { RoleGate } from "@/components/shell/role-gate";
import { LostRevenueScreen } from "@/features/care/lost-revenue-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Lost revenue" };

export default function Page() {
  return (
    <RoleGate allow={["owner"]} permission="reports">
      <LostRevenueScreen />
    </RoleGate>
  );
}
