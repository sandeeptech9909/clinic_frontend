"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { clearToken } from "@/api/client";
import { ClinicTurnLogo } from "@/components/brand/logo";
import { homeFor, mayOpenPage } from "@/lib/account-pages";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Building2, ClipboardList, IndianRupee, LogOut, Menu, ReceiptIndianRupee, Search, Settings, Users, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

type LabLink = { href: string; label: string; icon: LucideIcon; owner: boolean };

// The same groups and look as a clinic's sidebar: work first, then money, then the lab itself.
const SECTIONS: Array<{ label: string; links: LabLink[] }> = [
  {
    label: "Work",
    links: [
      { href: "/dental-lab/cases", label: "Cases", icon: ClipboardList, owner: false },
      { href: "/dental-lab/search", label: "Search work", icon: Search, owner: false },
      { href: "/dental-lab/clinics", label: "Clinics", icon: Building2, owner: false },
      { href: "/dental-lab/prices", label: "Price list", icon: IndianRupee, owner: false },
    ],
  },
  {
    label: "Money",
    links: [
      { href: "/dental-lab/invoices", label: "Invoices", icon: ReceiptIndianRupee, owner: true },
      { href: "/dental-lab/revenue", label: "Revenue", icon: BarChart3, owner: true },
    ],
  },
  { label: "Lab", links: [{ href: "/dental-lab/team", label: "Team", icon: Users, owner: true }] },
];
const SETTINGS: LabLink = { href: "/dental-lab/settings", label: "Settings", icon: Settings, owner: true };
const ALL = [...SECTIONS.flatMap((section) => section.links), SETTINGS];

const isActive = (href: string, pathname: string) => pathname === href || pathname.startsWith(`${href}/`);

/** The dental lab's own desk, built like a clinic's (sidebar, header, page area) but with nothing of a clinic's. */
export function DentalLabShell({ children }: { children: ReactNode }) {
  const session = useQuery(sessionQuery);
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const clinic = session.data?.clinic;
  const kind = clinic?.kind;
  const owner = session.data?.role === "owner";
  // Only a dental lab opens these pages: a clinic or a diagnostic lab goes back to its own desk.
  const notHere = Boolean(kind) && !mayOpenPage(kind, pathname);
  useEffect(() => {
    if (notHere) router.replace(homeFor(kind));
  }, [notHere, kind, router]);
  useEffect(() => setOpen(false), [pathname]);
  if (notHere) return null;

  function signOut() {
    clearToken();
    queryClient.clear();
    router.replace("/login");
  }

  const labName = clinic?.name ?? "Dental lab";
  const staffName = session.data?.name ?? "";
  const pageTitle = [...ALL].sort((x, y) => y.href.length - x.href.length).find((link) => isActive(link.href, pathname))?.label ?? "Dental lab";
  const plan = clinic?.subscriptionStatus === "trialing" ? "Free trial" : clinic?.subscriptionStatus === "active" ? "Dental Lab plan" : "Plan ended";

  return (
    <div className="clinic-app flex h-dvh max-h-dvh min-h-0 w-full flex-1 overflow-hidden bg-background font-sans [&_input]:min-w-0 [&_input]:max-w-full [&_select]:min-w-0 [&_select]:max-w-full [&_textarea]:min-w-0 [&_textarea]:max-w-full print:h-auto print:overflow-visible">
      <aside
        aria-label="Dental lab navigation"
        className={cn(
          "clinic-sidebar fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(272px,calc(100vw-44px))] flex-col overflow-hidden border-r border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)] text-sidebar-foreground transition-transform duration-200 ease-out md:visible md:static md:z-auto md:w-[232px] md:translate-x-0 md:pb-0 print:hidden",
          open ? "visible translate-x-0" : "invisible -translate-x-full",
        )}
      >
        <div className="flex h-16 shrink-0 items-center gap-2 border-b border-sidebar-border px-3">
          <Link href="/dental-lab/cases" className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden" title={labName}>
            {clinic?.logoUrl ? (
              <img src={clinic.logoUrl} alt={labName} className="size-9 shrink-0 rounded-xl border border-border bg-card object-contain p-0.5" />
            ) : (
              <ClinicTurnLogo className="grid size-9 shrink-0 place-items-center rounded-xl text-white" iconClassName="size-7" />
            )}
            <span className="min-w-0">
              <span className="block truncate text-[14px] leading-tight font-semibold tracking-[-0.02em]">{labName}</span>
              <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">Dental Lab · {plan}</span>
            </span>
          </Link>
          <button type="button" className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted md:hidden" aria-label="Close menu" onClick={() => setOpen(false)}>
            <X className="size-4" />
          </button>
        </div>

        <nav aria-label="Dental lab pages" className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 py-2.5 [scrollbar-width:thin]">
          {SECTIONS.map((section) => {
            const links = section.links.filter((link) => owner || !link.owner);
            if (!links.length) return null;
            return (
              <div key={section.label} className="flex flex-col gap-px">
                <p className="px-2.5 pb-1 text-[10.5px] font-semibold tracking-[0.08em] text-muted-foreground/75 uppercase">{section.label}</p>
                {links.map((link) => (
                  <NavItem key={link.href} link={link} active={isActive(link.href, pathname)} />
                ))}
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-sidebar-border px-2.5 py-2">
          {owner ? <NavItem link={SETTINGS} active={isActive(SETTINGS.href, pathname)} /> : null}
          <div className="mt-1.5 flex items-center gap-2.5 rounded-xl px-1.5 py-1">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-linear-to-br from-primary to-[oklch(0.42_0.08_195)] text-[12px] font-bold text-primary-foreground" aria-hidden>
              {staffName.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12.5px] leading-tight font-semibold">{staffName}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{owner ? "Owner" : "Lab staff"}</span>
            </span>
            <button
              type="button"
              aria-label="Sign out"
              title="Sign out"
              onClick={signOut}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </aside>
      {open ? <button type="button" aria-label="Close menu" className="fixed inset-0 z-40 bg-foreground/40 md:hidden" onClick={() => setOpen(false)} /> : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-30 flex h-16 w-full shrink-0 items-center border-b border-border/70 bg-card/90 backdrop-blur-xl supports-[backdrop-filter]:bg-card/80 print:hidden">
          <div className="flex h-full w-full min-w-0 items-center gap-2.5 px-3 sm:px-5">
            <button className="grid size-9 shrink-0 place-items-center rounded-xl border border-border text-foreground hover:bg-muted md:hidden" type="button" aria-label="Open navigation menu" onClick={() => setOpen(true)}>
              <Menu className="size-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[17px] leading-tight font-semibold tracking-[-0.02em] text-foreground sm:text-lg">{pageTitle}</p>
              <p className="hidden truncate text-[11.5px] text-muted-foreground sm:block">
                {labName}
                {clinic?.city ? ` · ${clinic.city}` : ""}
              </p>
            </div>
          </div>
        </header>
        <div
          data-app-scroll
          className={
            pathname.startsWith("/dental-lab/settings")
              ? "flex min-h-0 flex-1 flex-col overflow-hidden print:h-auto print:overflow-visible"
              : "flex min-h-0 flex-1 flex-col overflow-x-clip overflow-y-auto overscroll-contain md:[scrollbar-gutter:stable] print:h-auto print:overflow-visible"
          }
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function NavItem({ link, active }: { link: LabLink; active: boolean }) {
  const Icon = link.icon;
  return (
    <Link
      href={link.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group/nav relative flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors md:min-h-8 md:text-[13px]",
        active ? "bg-primary/10 font-semibold text-primary" : "text-foreground/70 hover:bg-muted hover:text-foreground",
      )}
    >
      {active ? <span aria-hidden className="absolute inset-y-1.5 -left-2.5 w-[3px] rounded-r-full bg-primary" /> : null}
      <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground group-hover/nav:text-foreground")} />
      {link.label}
    </Link>
  );
}
