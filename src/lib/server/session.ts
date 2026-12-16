import "server-only";

import { sessionQuery, type Session } from "@/api/auth/auth.api";
import { doctorsQuery, parseDoctors } from "@/api/doctors/doctors.api";
import { QueryClient, dehydrate, type DehydratedState } from "@tanstack/react-query";
import { cookies } from "next/headers";
import { connection } from "next/server";

const TOKEN_KEY = "clinic-token";

/** `API_INTERNAL_URL` (server only): the API's address inside the server, so a page load skips the public door. */
function apiBase() {
  return (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || "https://api.clinicturn.com").replace(/\/$/, "");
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

async function readOnServer(token: string, path: string, timeoutMs?: number): Promise<unknown> {
  try {
    const response = await fetch(`${apiBase()}${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export async function fetchSessionOnServer(token: string): Promise<Session | null> {
  const parsed = (await readOnServer(token, "/auth/me")) as Session | null;
  if (!parsed || typeof parsed !== "object" || !("id" in parsed)) return null;
  return parsed;
}

/**
 * Prefetch `/auth/me` into a per-request QueryClient for HydrationBoundary. `doctors`: also the
 * doctors list, which the queue, the doctor desk and the dashboard need before they can ask for
 * anything else. It only saves a step, so the page never waits long for it: the browser asks itself.
 */
export async function dehydrateClinicSession({ doctors = false }: { doctors?: boolean } = {}): Promise<DehydratedState> {
  // Per request, never prerendered: dehydrate() stamps the current time.
  await connection();
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 5 * 60_000, retry: false },
    },
  });
  const token = await readSessionToken();
  if (!token) return dehydrate(queryClient);

  const [session, roster] = await Promise.all([
    fetchSessionOnServer(token),
    doctors ? readOnServer(token, "/doctors", 800).then(parseDoctors) : null,
  ]);
  if (session) {
    queryClient.setQueryData(sessionQuery.queryKey, session);
    if (roster) queryClient.setQueryData(doctorsQuery.queryKey, roster);
  }
  return dehydrate(queryClient);
}
