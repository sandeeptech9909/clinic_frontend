import { SetupWizard } from "@/features/onboarding/setup-wizard";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Set up your clinic" };

export default function OnboardingSetupPage() {
  return (
    <Suspense>
      <SetupWizard />
    </Suspense>
  );
}
