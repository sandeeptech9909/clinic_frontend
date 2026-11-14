"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { RoleGate } from "@/components/shell/role-gate";
import { FormPageSkeleton } from "@/components/ui/modern-loader";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Doctor role shortcut: opens their own edit profile. */
export default function MyDoctorProfilePage() {
  return (
    <RoleGate allow={["doctor"]} fallbackHref="/app/doctor">
      <MyDoctorRedirect />
    </RoleGate>
  );
}

function MyDoctorRedirect() {
  const session = useQuery(sessionQuery);
  const router = useRouter();
  const doctorId = session.data?.doctorId;

  useEffect(() => {
    if (!session.data) return;
    if (doctorId) router.replace(`/app/doctors/${doctorId}/edit`);
    else router.replace("/app/doctor");
  }, [session.data, doctorId, router]);

  return <FormPageSkeleton columns={2} />;
}
