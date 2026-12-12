import { ReferralsPage } from "@/features/referrals/referrals-page";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Referrals" };

export default function Page() {
  return <ReferralsPage />;
}
