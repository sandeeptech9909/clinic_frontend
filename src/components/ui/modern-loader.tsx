"use client";

// Client code on purpose: rendered as server components, the bigger skeletons are streamed in pieces, and a
// piece that arrives after the real page has replaced the skeleton throws "reading 'parentNode'" in the browser.
import { skeletonClass } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Page } from "@/components/shell/page";
import type { ReactNode } from "react";

function Bone({ className }: { className?: string }) {
  return <div className={cn(skeletonClass, className)} aria-hidden />;
}

function PageChrome({
  titleWidth = "w-48",
  detailWidth = "w-72",
  action = true,
  children,
  className,
}: {
  titleWidth?: string;
  detailWidth?: string;
  action?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Page className={cn("animate-in fade-in duration-300", className)}>
      <span className="sr-only" role="status">Loading…</span>
      <div className="flex flex-col gap-3 pb-1 pt-0.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-2">
          <Bone className={cn("h-7 sm:h-8", titleWidth)} />
          <Bone className={cn("h-3.5 max-w-full", detailWidth)} />
        </div>
        {action ? (
          <div className="flex flex-wrap gap-2">
            <Bone className="h-10 w-28" />
            <Bone className="h-10 w-24" />
          </div>
        ) : null}
      </div>
      {children}
    </Page>
  );
}

function ToolbarBone({ primary = true }: { primary?: boolean }) {
  return (
    <div className="flex flex-col gap-2 border-b border-border/60 bg-card p-2.5 sm:flex-row sm:items-center sm:justify-between sm:p-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <Bone className="h-9 w-full max-w-xs rounded-xl" />
        <Bone className="h-8 w-28 rounded-xl" />
        <Bone className="h-8 w-24 rounded-xl" />
      </div>
      {primary ? <Bone className="h-9 w-28 shrink-0 rounded-xl" /> : null}
    </div>
  );
}

function ListRowBone() {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/80 p-3">
      <div className="flex min-w-0 items-center gap-3">
        <Bone className="size-10 shrink-0 rounded-xl" />
        <div className="space-y-1.5">
          <Bone className="h-4 w-36" />
          <Bone className="h-3 w-24" />
        </div>
      </div>
      <Bone className="h-8 w-20 shrink-0" />
    </div>
  );
}

function StatBone() {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
      <div className="flex items-center justify-between">
        <Bone className="h-3 w-16 rounded-md" />
        <Bone className="size-6 rounded-lg" />
      </div>
      <Bone className="h-7 w-16 rounded-lg" />
      <Bone className="h-2.5 w-28 rounded-md" />
    </div>
  );
}

/** Default / session / dashboard fallback */
export function ModernPageLoader({
  message: _message,
  className,
}: {
  message?: string;
  className?: string;
}) {
  return <DashboardPageSkeleton className={className} />;
}

export function DashboardPageSkeleton({ className }: { className?: string }) {
  return (
    <PageChrome className={className} titleWidth="w-56" detailWidth="w-64">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <StatBone key={i} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {[0, 1].map((col) => (
          <section key={col} className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex items-center justify-between border-b border-border/60 pb-3">
              <Bone className="h-4 w-28" />
              <Bone className="h-7 w-16" />
            </div>
            <div className="space-y-2.5">
              {[0, 1, 2].map((row) => (
                <ListRowBone key={row} />
              ))}
            </div>
          </section>
        ))}
      </div>
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <Bone className="h-4 w-24" />
          <Bone className="h-3 w-20" />
        </div>
        <div className="space-y-2 p-4">
          {[0, 1, 2].map((row) => (
            <Bone key={row} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      </section>
    </PageChrome>
  );
}

export function QueuePageSkeleton() {
  return (
    <Page className="h-full max-h-full min-h-0 animate-in fade-in duration-300">
      <span className="sr-only" role="status">Loading queue…</span>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <ToolbarBone />
        <div className="grid min-h-0 flex-1 gap-3 p-3 lg:grid-cols-3">
          {[0, 1, 2].map((col) => (
            <div key={col} className="flex flex-col gap-2.5 rounded-2xl border border-border/80 bg-muted/15 p-3">
              <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                <Bone className="h-4 w-24" />
                <Bone className="size-6 rounded-full" />
              </div>
              {[0, 1, 2].map((card) => (
                <div key={card} className="space-y-2 rounded-xl border border-border/70 bg-card p-3 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <Bone className="h-6 w-12 rounded-lg" />
                    <Bone className="h-4 w-16 rounded-md" />
                  </div>
                  <Bone className="h-4 w-36" />
                  <Bone className="h-3 w-24" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
}

export function AppointmentsPageSkeleton() {
  return (
    <Page className="h-full max-h-full min-h-0 animate-in fade-in duration-300">
      <span className="sr-only" role="status">Loading appointments…</span>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <ToolbarBone />
        <div className="flex flex-1 flex-col gap-2.5 p-3 sm:p-4">
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/60 p-3">
              <Bone className="h-10 w-14 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Bone className="h-4 w-40 max-w-full" />
                <Bone className="h-3 w-28 max-w-[70%]" />
              </div>
              <Bone className="hidden h-7 w-20 sm:block" />
              <Bone className="h-8 w-16 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
}

export function PatientsPageSkeleton() {
  return (
    <Page className="h-full max-h-full min-h-0 animate-in fade-in duration-300">
      <span className="sr-only" role="status">Loading patients…</span>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <ToolbarBone />
        <div className="flex flex-1 flex-col gap-2.5 p-3">
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="flex items-center gap-3 rounded-xl border border-border/70 p-3">
              <Bone className="size-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Bone className="h-4 w-44 max-w-full" />
                <Bone className="h-3 w-32 max-w-[65%]" />
              </div>
              <Bone className="hidden h-7 w-16 sm:block" />
              <Bone className="h-8 w-20 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
}

export function DoctorsPageSkeleton() {
  return (
    <PageChrome titleWidth="w-40" detailWidth="w-80">
      {[0, 1].map((card) => (
        <section key={card} className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <Bone className="size-12 rounded-2xl" />
              <div className="space-y-2">
                <Bone className="h-5 w-40" />
                <Bone className="h-3.5 w-28" />
              </div>
            </div>
            <div className="flex gap-2">
              <Bone className="h-9 w-20" />
              <Bone className="h-9 w-20" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Bone className="h-20 rounded-2xl" />
            <Bone className="h-20 rounded-2xl" />
            <Bone className="h-20 rounded-2xl" />
          </div>
          <Bone className="h-16 w-full rounded-2xl" />
        </section>
      ))}
    </PageChrome>
  );
}

export function DoctorDeskSkeleton() {
  return (
    <PageChrome titleWidth="w-44" detailWidth="w-56" action>
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)]">
        <section className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
          <div className="mb-6 flex items-center justify-between border-b border-border pb-3">
            <Bone className="h-4 w-28" />
            <Bone className="h-7 w-24 rounded-xl" />
          </div>
          <Bone className="h-12 w-28 rounded-2xl" />
          <Bone className="mt-3 h-7 w-48" />
          <div className="mt-3 flex flex-wrap gap-2">
            <Bone className="h-7 w-20 rounded-xl" />
            <Bone className="h-7 w-24 rounded-xl" />
            <Bone className="h-7 w-28 rounded-xl" />
          </div>
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            <Bone className="h-28 rounded-2xl" />
            <Bone className="h-28 rounded-2xl" />
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Bone className="h-10 w-32" />
            <Bone className="h-10 w-28" />
            <Bone className="h-10 w-24" />
          </div>
        </section>
        <section className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
          <Bone className="mb-4 h-4 w-32" />
          <div className="space-y-2.5">
            {[0, 1, 2, 3, 4].map((row) => (
              <ListRowBone key={row} />
            ))}
          </div>
        </section>
      </div>
    </PageChrome>
  );
}

export function ListFeedSkeleton({ label = "Loading…" }: { label?: string }) {
  return (
    <Page className="h-full max-h-full min-h-0 overflow-hidden animate-in fade-in duration-300">
      <span className="sr-only" role="status">{label}</span>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card">
        <div className="shrink-0 border-b border-border px-3 py-3 sm:px-4">
          <ToolbarBone />
        </div>
        <div className="flex flex-col gap-2 p-4">
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="flex items-start gap-3 rounded-xl border border-border/60 px-3 py-3">
              <Bone className="mt-0.5 size-9 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Bone className="h-4 w-48 max-w-full" />
                <Bone className="h-3 w-full max-w-md" />
                <Bone className="h-3 w-24" />
              </div>
              <Bone className="h-6 w-14 shrink-0 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </Page>
  );
}

export function TeamPageSkeleton() {
  return (
    <PageChrome titleWidth="w-36" detailWidth="w-96" action={false}>
      <section className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
        <Bone className="h-4 w-40" />
        <Bone className="mt-2 h-3.5 w-72 max-w-full" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Bone className="h-11 w-full" />
          <Bone className="h-11 w-full" />
          <Bone className="h-11 w-full sm:col-span-2" />
          <Bone className="h-10 w-44" />
        </div>
      </section>
      <section className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5">
        <Bone className="h-4 w-36" />
        <div className="mt-3 space-y-3">
          {[0, 1, 2].map((row) => (
            <div key={row} className="flex items-center justify-between border-b border-border py-3 last:border-0">
              <Bone className="h-4 w-32" />
              <Bone className="h-4 w-44" />
            </div>
          ))}
        </div>
      </section>
    </PageChrome>
  );
}

export function SettingsPageSkeleton() {
  return (
    <Page className="animate-in fade-in duration-300">
      <span className="sr-only" role="status">Loading settings…</span>
      <div className="grid w-full min-w-0 max-w-6xl grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
          <Bone className="h-6 w-40" />
          <Bone className="h-11 w-full" />
          <Bone className="h-11 w-full" />
          <Bone className="h-11 w-full" />
          <Bone className="h-36 w-full rounded-2xl" />
          <Bone className="h-24 w-full rounded-2xl" />
          <Bone className="h-11 w-32 self-end" />
        </section>
        <div className="flex flex-col gap-4">
          <Bone className="h-56 w-full rounded-3xl" />
          <Bone className="h-48 w-full rounded-3xl" />
        </div>
      </div>
    </Page>
  );
}

export function FormPageSkeleton({ columns = 2 }: { columns?: 1 | 2 | 3 }) {
  return (
    <PageChrome titleWidth="w-44" detailWidth="w-72" action>
      <div
        className={cn(
          "grid gap-3",
          columns === 1 && "grid-cols-1",
          columns === 2 && "md:grid-cols-2",
          columns === 3 && "md:grid-cols-3",
        )}
      >
        {Array.from({ length: columns }).map((_, i) => (
          <section key={i} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs">
            <Bone className="h-5 w-28" />
            <Bone className="h-3.5 w-full" />
            <Bone className="h-3.5 w-[80%]" />
            <Bone className="mt-2 h-24 w-full rounded-2xl" />
            <Bone className="h-10 w-full" />
          </section>
        ))}
      </div>
    </PageChrome>
  );
}
