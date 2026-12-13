import { OwnerSettingsRedirect } from "@/components/shell/owner-settings-redirect";
import { RoleGate } from "@/components/shell/role-gate";
import { ToolGate } from "@/components/shell/tool-gate";
import { PackagesScreen } from "@/features/care/packages-screen";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Packages" };

export default function Page() {
  return (
    <OwnerSettingsRedirect hash="packages">
      <RoleGate allow={["owner", "receptionist"]} permission="packages">
        <ToolGate tool="packages" label="Packages">
          <PackagesScreen />
        </ToolGate>
      </RoleGate>
    </OwnerSettingsRedirect>
  );
}
