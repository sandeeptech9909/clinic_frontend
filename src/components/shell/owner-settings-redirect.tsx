"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

/**
 * Owner already has Feedback / Packages / Referrals inside Settings — send them there so the
 * same job is not two separate pages. Reception (and other staff) keep the standalone route.
 */
export function OwnerSettingsRedirect({
  hash,
  children,
}: {
  hash: "feedback" | "packages" | "referrals";
  children: ReactNode;
}) {
  const session = useQuery(sessionQuery);
  const router = useRouter();
  const owner = session.data?.role === "owner";

  useEffect(() => {
    if (owner) router.replace(`/app/settings#${hash}`);
  }, [owner, hash, router]);

  if (owner) return null;
  return children;
}
