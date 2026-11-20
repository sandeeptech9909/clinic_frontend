"use client";

import { deskEntryPath, sessionQuery } from "@/api/auth/auth.api";
import { ApiError, clearToken, getToken } from "@/api/client";
import { DashboardPageSkeleton } from "@/components/ui/modern-loader";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useQuery({
    ...sessionQuery,
    enabled: typeof window !== "undefined",
  });
  const role = session.data?.role;
  const needsPlan = Boolean(session.data && deskEntryPath(session.data) === "/onboarding/plan");
  const authRejected =
    session.error instanceof ApiError && (session.error.status === 401 || session.error.status === 403);

  useEffect(() => {
    // Prefer /auth/me over the non-secret marker. Marker alone is only a fast-path hint.
    if (typeof window !== "undefined" && !getToken() && session.isFetched && !session.data) {
      router.replace("/login");
      return;
    }
    // Only a rejected session signs the user out. A dropped connection or a server error
    // must not discard a valid session.
    if (authRejected) {
      clearToken();
      queryClient.clear();
      router.replace("/login");
      return;
    }
    if (role === "superadmin") {
      clearToken();
      queryClient.clear();
      router.replace("/login");
      return;
    }
    // A collector never opens the desk; its screen lives at /collect.
    if (role === "collector") {
      router.replace("/collect");
      return;
    }
    // Signup’s plan step must finish before the desk shell opens.
    if (needsPlan) {
      router.replace("/onboarding/plan");
    }
  }, [authRejected, needsPlan, queryClient, role, router, session.data, session.isFetched]);

  const show = Boolean(session.data) && role !== "superadmin" && role !== "collector" && !needsPlan;
  const unreachable = session.isError && !authRejected;

  // Always render `{children}` so App Router does not drop the page segment.
  // Hide the shell until session is ready so role-filtered UI never flashes.
  return (
    <>
      {show ? null : unreachable ? (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-sm text-muted-foreground">We could not reach the server. Your session is still saved.</p>
          <button
            type="button"
            className="rounded-xl border border-border px-4 py-2 text-sm font-semibold"
            onClick={() => void session.refetch()}
          >
            Try again
          </button>
        </div>
      ) : needsPlan ? (
        <div className="flex min-h-screen flex-col items-center justify-center gap-2 p-6 text-center">
          <p className="text-sm font-medium text-foreground">One more step…</p>
          <p className="text-xs text-muted-foreground">Choose your plan before the desk opens.</p>
        </div>
      ) : (
        <DashboardPageSkeleton />
      )}
      <div className={show ? "contents" : "hidden"} aria-hidden={!show}>
        {children}
      </div>
    </>
  );
}
