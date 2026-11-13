import { OnboardingPlanScreen } from "@/features/onboarding/onboarding-plan-screen";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Choose your plan" };

export default function OnboardingPlanPage() {
  return (
    <Suspense>
      <OnboardingPlanScreen />
    </Suspense>
  );
}
