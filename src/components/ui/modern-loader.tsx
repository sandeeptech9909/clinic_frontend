"use client";

import { cn } from "@/lib/utils";
import { ShieldCheck } from "lucide-react";

export function ModernPageLoader({
  message = "Syncing live clinic queue…",
  className,
}: {
  message?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-[1680px] 2xl:max-w-[1880px] flex-col gap-6 px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8 xl:px-10 animate-in fade-in duration-300",
        className
      )}
    >
      {/* Top Live Sync Pill (Ultra-modern glowing status badge) */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary shadow-xs backdrop-blur-md">
          <span className="relative flex size-2">
            <span className="pulse-ring-active absolute inline-flex h-full w-full rounded-full bg-primary" />
            <span className="relative inline-flex size-2 rounded-full bg-primary" />
          </span>
          <span className="tracking-wide">{message}</span>
        </div>

        <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-muted-foreground/80">
          <ShieldCheck className="size-3.5 text-emerald-500" />
          <span>Encrypted Clinic Channel</span>
        </div>
      </div>

      {/* Header Bar Skeleton */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="skeleton h-3.5 w-24 rounded-md" />
          <div className="skeleton h-8 w-60 rounded-xl sm:h-9 sm:w-72" />
          <div className="skeleton h-3.5 w-80 rounded-md" />
        </div>
        <div className="flex items-center gap-2 pt-2 sm:pt-0">
          <div className="skeleton h-10 w-24 rounded-xl" />
          <div className="skeleton h-10 w-32 rounded-xl" />
        </div>
      </div>

      {/* 4 Stat Cards Row Skeleton */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card/60 p-4 shadow-xs backdrop-blur-md"
          >
            <div className="flex items-center justify-between">
              <div className="skeleton h-3 w-16 rounded-md" />
              <div className="skeleton size-6 rounded-lg" />
            </div>
            <div className="skeleton h-7 w-20 rounded-lg" />
            <div className="skeleton h-2.5 w-28 rounded-md" />
          </div>
        ))}
      </div>

      {/* Main Grid / Content Skeletons */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-4 rounded-3xl border border-border/80 bg-card/60 p-5 shadow-xs backdrop-blur-md lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border/60 pb-3">
            <div className="skeleton h-5 w-40 rounded-lg" />
            <div className="skeleton h-8 w-24 rounded-lg" />
          </div>
          <div className="flex flex-col gap-3">
            {[1, 2, 3, 4].map((j) => (
              <div
                key={j}
                className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/20 p-3"
              >
                <div className="flex items-center gap-3">
                  <div className="skeleton size-9 rounded-xl" />
                  <div className="flex flex-col gap-1.5">
                    <div className="skeleton h-4 w-32 rounded-md" />
                    <div className="skeleton h-2.5 w-20 rounded-md" />
                  </div>
                </div>
                <div className="skeleton h-7 w-20 rounded-lg" />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4 rounded-3xl border border-border/80 bg-card/60 p-5 shadow-xs backdrop-blur-md">
          <div className="skeleton h-5 w-32 rounded-lg" />
          <div className="skeleton h-32 w-full rounded-2xl" />
          <div className="skeleton h-24 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export function QueuePageSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] 2xl:max-w-[1880px] flex-col gap-5 px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8 xl:px-10 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="flex items-center justify-between">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary shadow-xs">
          <span className="relative flex size-2">
            <span className="pulse-ring-active absolute inline-flex h-full w-full rounded-full bg-primary" />
            <span className="relative inline-flex size-2 rounded-full bg-primary" />
          </span>
          <span>Live Queue Feed Active</span>
        </div>
        <div className="skeleton h-8 w-28 rounded-xl" />
      </div>

      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="skeleton h-3.5 w-24 rounded-md" />
          <div className="skeleton h-8 w-56 rounded-xl" />
        </div>
        <div className="flex items-center gap-2">
          <div className="skeleton h-9 w-24 rounded-xl" />
          <div className="skeleton h-9 w-28 rounded-xl" />
        </div>
      </div>

      {/* 3 Queue Columns Skeleton */}
      <div className="grid gap-4 md:grid-cols-3">
        {[1, 2, 3].map((col) => (
          <div
            key={col}
            className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card/70 p-4 shadow-xs"
          >
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <div className="skeleton h-4 w-28 rounded-md" />
              <div className="skeleton size-6 rounded-full" />
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              {[1, 2, 3].map((card) => (
                <div
                  key={card}
                  className="flex flex-col gap-2 rounded-xl border border-border/70 bg-background/80 p-3 shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="skeleton h-6 w-12 rounded-lg" />
                    <div className="skeleton h-4 w-16 rounded-md" />
                  </div>
                  <div className="skeleton h-4 w-36 rounded-md" />
                  <div className="skeleton h-3 w-24 rounded-md" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SettingsPageSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] 2xl:max-w-[1880px] flex-col gap-6 px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8 xl:px-10 animate-in fade-in duration-300">
      <div className="flex flex-col gap-1.5">
        <div className="skeleton h-3.5 w-24 rounded-md" />
        <div className="skeleton h-8 w-64 rounded-xl" />
        <div className="skeleton h-3.5 w-80 rounded-md" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="flex flex-col gap-4 rounded-3xl border border-border/80 bg-card/60 p-6 shadow-xs">
          <div className="skeleton h-6 w-40 rounded-lg" />
          <div className="skeleton h-11 w-full rounded-xl" />
          <div className="skeleton h-11 w-full rounded-xl" />
          <div className="skeleton h-36 w-full rounded-2xl" />
          <div className="skeleton h-24 w-full rounded-2xl" />
          <div className="skeleton h-11 w-32 rounded-xl self-end" />
        </div>

        <div className="flex flex-col gap-4">
          <div className="skeleton h-56 w-full rounded-3xl" />
          <div className="skeleton h-48 w-full rounded-3xl" />
        </div>
      </div>
    </div>
  );
}
