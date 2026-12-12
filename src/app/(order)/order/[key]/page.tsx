import { PublicOrderScreen } from "@/features/dental-lab/public-order-screen";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Send an order to your lab", robots: { index: false, follow: false } };

/** Opened from the QR code a dental lab gives a clinic: no login, no payment. */
export default function OrderPage({ params }: { params: Promise<{ key: string }> }) {
  return (
    <Suspense>
      <OrderKey params={params} />
    </Suspense>
  );
}

async function OrderKey({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return <PublicOrderScreen orderKey={key} />;
}
