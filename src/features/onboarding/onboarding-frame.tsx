"use client";

import { SIGN_OUT_FAILED, signOutOnServer } from "@/api/client";
import { toast } from "@/components/ui/toaster";
import { ClinicTurnLogo } from "@/components/brand/logo";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/** A clean page for the last signup step: no desk sidebar or header until setup is finished. */
export function OnboardingFrame({ who, children }: { who?: string; children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  return (
    // The page body never scrolls (the desk scrolls its own panes), so this frame is the scroll box:
    // without it a step taller than the screen hides its own Save button.
    <div className="flex h-dvh flex-col overflow-y-auto overscroll-contain bg-background">
      <header className="flex items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-5">
        <span className="inline-flex items-center gap-2.5">
          <ClinicTurnLogo className="size-9 rounded-xl" iconClassName="size-7" />
          <span className="text-lg font-semibold tracking-tight">
            Clinic<span className="font-medium text-primary">Turn</span>
          </span>
        </span>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          {who ? <span className="hidden sm:inline">Signed in as {who}</span> : null}
          <button
            type="button"
            className="rounded-lg border border-border px-2.5 py-1.5 font-medium text-foreground hover:bg-muted"
            onClick={async () => {
              try {
                await signOutOnServer();
              } catch {
                toast.error(SIGN_OUT_FAILED);
                return;
              }
              queryClient.clear();
              router.replace("/login");
            }}
          >
            Sign out
          </button>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-12 sm:px-8">{children}</main>
    </div>
  );
}
