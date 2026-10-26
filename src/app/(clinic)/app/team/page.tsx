import { RoleGate } from "@/components/shell/role-gate";
import { TeamScreen } from "@/features/team/team-screen";
import { ROUTE_ROLES } from "@/lib/roles";

export default function TeamPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.team}>
      <TeamScreen />
    </RoleGate>
  );
}
