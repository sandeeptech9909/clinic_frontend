"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError, clearToken, getToken } from "@/api/client";
import { ModernPageLoader } from "@/components/ui/modern-loader";
import { adminUrl } from "@/lib/apps";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

export function AuthGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const session = useQuery({
    ...sessionQuery,
    enabled: typeof window !== "undefined",
  });
  const role = session.data?.role;
  const authRejected =
    session.error instanceof ApiError && (session.error.status === 401 || session.error.status === 403);

  useEffect(() => {
    if (typeof window !== "undefined" && !getToken()) {
      router.replace("/login");
      return;
    }
    // Only a rejected session signs the user out. A dropped connection or a server error
    // must not discard a valid token.
    if (authRejected) {
      clearToken();
      router.replace("/login");
    }
    if (role === "superadmin") {
      clearToken();
      window.location.replace(`${adminUrl()}/login`);
    }
  }, [authRejected, role, router]);

  const show = Boolean(session.data) && role !== "superadmin";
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
      ) : (
        <ModernPageLoader message="Verifying clinic session…" />
      )}
      <div className={show ? "contents" : "hidden"} aria-hidden={!show}>
        {children}
      </div>
    </>
  );
}
