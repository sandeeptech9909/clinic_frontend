import { RoleGate } from "@/components/shell/role-gate";
import { FormPageSkeleton } from "@/components/ui/modern-loader";
import { EditDoctorScreen } from "@/features/doctors/edit-doctor-screen";
import { ROUTE_ROLES } from "@/lib/roles";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Edit doctor",
};

export default function EditDoctorPage({ params }: { params: Promise<{ doctorId: string }> }) {
  return (
    <RoleGate allow={ROUTE_ROLES.doctors}>
      <Suspense fallback={<FormPageSkeleton columns={2} />}>
        <EditDoctorAsync params={params} />
      </Suspense>
    </RoleGate>
  );
}

async function EditDoctorAsync({ params }: { params: Promise<{ doctorId: string }> }) {
  const { doctorId } = await params;
  return <EditDoctorScreen doctorId={doctorId} />;
}
