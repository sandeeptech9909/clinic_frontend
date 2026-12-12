import { Skeleton } from "@/components/ui/skeleton";
import { LabInvoiceScreen } from "@/features/dental-lab/lab-invoice-screen";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Invoice" };

export default function Page({ params }: { params: Promise<{ invoiceId: string }> }) {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
      <Screen params={params} />
    </Suspense>
  );
}

async function Screen({ params }: { params: Promise<{ invoiceId: string }> }) {
  const { invoiceId } = await params;
  return <LabInvoiceScreen invoiceId={invoiceId} />;
}
