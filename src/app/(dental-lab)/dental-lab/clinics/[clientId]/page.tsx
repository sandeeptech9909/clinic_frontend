import { Skeleton } from "@/components/ui/skeleton";
import { LabClinicScreen } from "@/features/dental-lab/lab-clinic-screen";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Clinic" };

export default function Page({ params }: { params: Promise<{ clientId: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
      <Screen params={params} />
    </Suspense>
  );
}

async function Screen({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  return <LabClinicScreen clientId={clientId} />;
}
