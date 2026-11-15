import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton max-w-full rounded-xl motion-reduce:animate-none", className)} />;
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading clinic page" className="flex w-full min-w-0 flex-col gap-3 p-2 sm:gap-4">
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
