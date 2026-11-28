import { RoleGate } from "@/components/shell/role-gate";
import { FormPageSkeleton } from "@/components/ui/modern-loader";
import { DoctorSetupScreen } from "@/features/doctors/doctor-setup-screen";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Doctor setup",
};

export default function DoctorSetupPage({ params }: { params: Promise<{ doctorId: string }> }) {
  return (
    <RoleGate allow={["owner"]}>
      <Suspense fallback={<FormPageSkeleton columns={1} />}>
        <DoctorSetupAsync params={params} />
      </Suspense>
    </RoleGate>
  );
}

async function DoctorSetupAsync({ params }: { params: Promise<{ doctorId: string }> }) {
  const { doctorId } = await params;
  return <DoctorSetupScreen doctorId={doctorId} />;
}
