import { RoleGate } from "@/components/shell/role-gate";
import { MyDoctorRedirect } from "@/features/doctors/my-doctor-redirect";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "My profile" };

/** Doctor role shortcut: opens their own edit profile. */
export default function MyDoctorProfilePage() {
  return (
    <RoleGate allow={["doctor"]} fallbackHref="/app/doctor">
      <MyDoctorRedirect />
    </RoleGate>
  );
}
