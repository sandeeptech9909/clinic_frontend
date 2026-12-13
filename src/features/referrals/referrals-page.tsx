"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { OwnerSettingsRedirect } from "@/components/shell/owner-settings-redirect";
import { RoleGate } from "@/components/shell/role-gate";
import { ReferralsScreen } from "@/features/referrals/referrals-screen";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Clinic referrals; a lab account has its own referrals page, so it is sent there. */
export function ReferralsPage() {
  const session = useQuery(sessionQuery);
  const router = useRouter();
  const isLab = session.data?.clinic?.kind === "lab";

  useEffect(() => {
    if (isLab) router.replace("/app/lab/referrals");
  }, [isLab, router]);

  if (isLab) return null;

  return (
    <OwnerSettingsRedirect hash="referrals">
      <RoleGate allow={["owner", "receptionist"]} permission="referrals">
        <ReferralsScreen />
      </RoleGate>
    </OwnerSettingsRedirect>
  );
}
