import { LabSearchScreen } from "@/features/dental-lab/lab-search-screen";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = { title: "Orders" };

/** One Orders screen: the tabs (to accept, on the bench, due, delivered, all) and full search with filters. */
export default function Page() {
  return (
    <Suspense>
      <LabSearchScreen />
    </Suspense>
  );
}
