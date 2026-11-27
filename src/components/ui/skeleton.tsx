import { cn } from "@/lib/utils";

/** A loading block with a soft light sweep (Tailwind only; the sweep stops for reduced motion). */
export const skeletonClass =
  "relative max-w-full overflow-hidden rounded-xl bg-[oklch(0.93_0.01_185)] dark:bg-muted after:absolute after:inset-0 after:animate-shimmer after:bg-linear-to-r after:from-transparent after:via-white/70 after:to-transparent after:content-[''] motion-reduce:after:animate-none dark:after:via-white/10";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn(skeletonClass, className)} />;
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading clinic page" className="flex w-full min-w-0 flex-col gap-4 p-3 sm:gap-5 sm:p-5 lg:p-6">
      <Skeleton className="h-10 w-56" />
      <Skeleton className="h-4 w-72" />
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-44" />
        <Skeleton className="h-44" />
        <Skeleton className="h-44" />
      </div>
    </div>
  );
}
