import { buttonVariants } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** The top of a detail page: back to the list, what this is (case, clinic, invoice), a few facts, and its actions. */
export function DetailHeader({ back, title, facts, badge, action }: { back: { href: string; label: string }; title: string; facts?: ReactNode; badge?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <Link href={back.href} className={buttonVariants({ variant: "ghost", size: "sm", className: "-ml-2 self-start text-muted-foreground" })}>
        <ArrowLeft className="size-4" /> {back.label}
      </Link>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="wrap-anywhere text-lg sm:text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
            {badge}
          </div>
          {facts ? <p className="mt-1 text-sm text-muted-foreground">{facts}</p> : null}
        </div>
        {action ? <div className="flex flex-wrap items-center gap-2 [&>a]:min-h-10 [&>button]:min-h-10">{action}</div> : null}
      </div>
    </div>
  );
}
