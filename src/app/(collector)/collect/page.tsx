import { CollectorScreen } from "@/features/lab/collector-screen";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "My collections" };

/** A lab collector's only screen, outside the desk: built for a phone on the road. */
export default function CollectPage() {
  return (
    <Suspense>
      <CollectorScreen />
    </Suspense>
  );
}
