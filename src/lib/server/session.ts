import "server-only";

import { sessionQuery, type Session } from "@/api/auth/auth.api";
import { QueryClient, dehydrate, type DehydratedState } from "@tanstack/react-query";
import { cookies } from "next/headers";
import { connection } from "next/server";

const TOKEN_KEY = "clinic-token";

function apiBase() {
  return (process.env.NEXT_PUBLIC_API_URL ?? "https://api.clinicturn.com").replace(/\/$/, "");
}

/** Cookie is set by the browser login flow — readable on the server for RSC prefetch. */
export async function readSessionToken(): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(TOKEN_KEY)?.value;
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function fetchSessionOnServer(token: string): Promise<Session | null> {
  try {
    const response = await fetch(`${apiBase()}/auth/me`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    const parsed = body as Session;
    if (!parsed || typeof parsed !== "object" || !("id" in parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Prefetch `/auth/me` into a per-request QueryClient for HydrationBoundary. */
export async function dehydrateClinicSession(): Promise<DehydratedState> {
  // Per request, never prerendered: dehydrate() stamps the current time.
  await connection();
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 5 * 60_000, retry: false },
    },
  });
  const token = await readSessionToken();
  if (!token) return dehydrate(queryClient);

  const session = await fetchSessionOnServer(token);
  if (session) {
    queryClient.setQueryData(sessionQuery.queryKey, session);
  }
  return dehydrate(queryClient);
}
