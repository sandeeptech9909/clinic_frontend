import { redirect } from "next/navigation";

/** Old address of the plan step. It now lives outside the desk, at /onboarding/plan. */
export default function ChoosePlanPage() {
  redirect("/onboarding/plan");
}
