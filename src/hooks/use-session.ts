"use client";

import { sessionQuery, type Session } from "@/api/auth/auth.api";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";

/** Shared session subscription — server state via TanStack Query only. */
export function useSession() {
  return useQuery(sessionQuery);
}

/** Prefer inside AuthGate / Suspense where session is guaranteed. */
export function useSessionSuspense() {
  return useSuspenseQuery(sessionQuery);
}

export type { Session };
