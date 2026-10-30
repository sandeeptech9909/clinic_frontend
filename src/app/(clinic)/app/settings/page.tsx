import { RoleGate } from "@/components/shell/role-gate";
import { SettingsPageSkeleton } from "@/components/ui/modern-loader";
import { SettingsScreen } from "@/features/settings/settings-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.settings}>
      <Suspense fallback={<SettingsPageSkeleton />}>
        <SettingsScreen />
      </Suspense>
    </RoleGate>
  );
}
