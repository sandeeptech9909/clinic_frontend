import { RoleGate } from "@/components/shell/role-gate";
import { FeedbackScreen } from "@/features/feedback/feedback-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Feedback" };

export default function FeedbackPage() {
  return (
    <RoleGate allow={ROUTE_ROLES.feedback} permission="feedback">
      <Suspense>
        <FeedbackScreen />
      </Suspense>
    </RoleGate>
  );
}
