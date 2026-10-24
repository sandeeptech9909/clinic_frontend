import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <main className={cn("clinic-page mx-auto flex w-full min-w-0 max-w-[1600px] flex-1 flex-col gap-4 p-2 sm:gap-5 [&>*]:min-w-0", className)}>
      {children}
    </main>
  );
}
export function PageHeader({ title, detail, action }: { title: string; detail?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 pb-1 pt-0.5 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-balance font-sans text-[23px] font-semibold leading-tight tracking-[-0.035em] text-foreground sm:text-2xl">{title}</h1>
        {detail ? <p className="mt-1 max-w-[65ch] text-xs leading-relaxed text-muted-foreground sm:text-sm">{detail}</p> : null}
      </div>
      {action ? <div className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-2 [&>a]:min-h-10 [&>button]:min-h-10 [&>select]:max-w-full sm:w-auto sm:shrink-0">{action}</div> : null}
    </div>
  );
}
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("rounded-2xl border border-border bg-card p-4 shadow-xs transition-[border-color,box-shadow] focus-within:border-primary/35 sm:p-5", className)}>{children}</section>;
}
export function ErrorText({ children }: { children: ReactNode }) {
  return <div role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/20 bg-destructive/8 px-3 py-2 text-sm font-medium text-destructive"><span className="size-1.5 shrink-0 rounded-full bg-destructive"/><span>{children}</span></div>;
}
