import { ClinicTurnLogo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import Link from "next/link";

export function SiteHeader({ active = "none" }: { active?: "signin" | "signup" | "none" }) {
  return (
    <header className="w-full border-b border-border/60 bg-background/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-8 sm:py-3.5">
        <Link href="/login" className="group flex min-w-0 items-center gap-2 sm:gap-2.5">
          <ClinicTurnLogo className="size-8 rounded-xl shadow-xs sm:size-9" iconClassName="size-4 sm:size-5" />
          <span className="truncate font-sans text-[15px] font-black tracking-tight text-foreground transition-colors group-hover:text-primary sm:text-base">
            Clinic
            <span className="bg-linear-to-r from-emerald-600 to-teal-600 bg-clip-text text-transparent">Turn</span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-border/80 bg-muted/40 p-0.5 sm:gap-1 sm:p-1">
          <Link
            href="/login"
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-xs transition-all sm:px-3.5",
              active === "signin"
                ? "bg-emerald-600 font-bold text-white shadow-2xs"
                : "font-semibold text-muted-foreground hover:text-foreground",
            )}
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className={cn(
              "rounded-lg px-2.5 py-1.5 text-xs transition-all sm:px-3.5",
              active === "signup"
                ? "bg-emerald-600 font-bold text-white shadow-2xs"
                : "font-semibold text-muted-foreground hover:text-foreground",
            )}
          >
            Sign Up
          </Link>
        </div>
      </div>
    </header>
  );
}
