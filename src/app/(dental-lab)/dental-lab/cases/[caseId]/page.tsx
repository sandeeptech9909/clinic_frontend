import { Skeleton } from "@/components/ui/skeleton";
import { LabCaseScreen } from "@/features/dental-lab/lab-case-screen";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Order" };

export default function Page({ params }: { params: Promise<{ caseId: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
      <CaseAsync params={params} />
    </Suspense>
  );
}

async function CaseAsync({ params }: { params: Promise<{ caseId: string }> }) {
  const { caseId } = await params;
  return <LabCaseScreen caseId={caseId} />;
}
