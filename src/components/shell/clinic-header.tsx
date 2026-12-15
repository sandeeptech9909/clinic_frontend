"use client";

import { canUse } from "@/lib/permissions";
import { sessionQuery } from "@/api/auth/auth.api";
import { SIGN_OUT_FAILED, signOutOnServer } from "@/api/client";
import { toast } from "@/components/ui/toaster";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { InboxBell } from "@/features/inbox/inbox-bell";
import { BranchSwitcher } from "@/features/org/branch-switcher";
import { SetupProgressButton } from "@/features/onboarding/setup-checklist";
import { useClinicClockLabel } from "@/lib/clinic-clock";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Clock3, LogOut, Menu, UserPlus, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

/** Page names for the header and the browser tab. `parent` shows as a breadcrumb. */
const pages: Array<{ href: string; label: string; parent?: { href: string; label: string } }> = [
  { href: "/app/queue", label: "Queue" },
  { href: "/app/lab/tests", label: "Tests" },
  { href: "/app/lab/referrals", label: "Referrals" },
  { href: "/app/lab", label: "Samples" },
  { href: "/app/referrals", label: "Referrals" },
  { href: "/app/plans", label: "Treatment plans" },
  { href: "/app/packages", label: "Packages" },
  { href: "/app/attendance", label: "Attendance" },
  { href: "/app/walk-in", label: "Walk-in" },
  { href: "/app/appointments", label: "Appointments" },
  { href: "/app/history", label: "Visit history" },
  { href: "/app/rx-library", label: "Medicines & diagnoses" },
  { href: "/app/doctor", label: "Doctor Desk" },
  { href: "/app/patients", label: "Patients" },
  { href: "/app/doctors/me", label: "My profile" },
  { href: "/app/doctors/new", label: "Add doctor", parent: { href: "/app/doctors", label: "Doctors" } },
  { href: "/app/doctors", label: "Doctors" },
  { href: "/app/team", label: "Reception" },
  { href: "/app/activity", label: "Activity log" },
  { href: "/app/settings", label: "Settings" },
  { href: "/app/activity", label: "Activity log" },
  { href: "/app/billing", label: "Billing" },
  { href: "/app/lost-revenue", label: "Lost revenue" },
  { href: "/app/recall", label: "Recall" },
  { href: "/app/reports", label: "Reports" },
  { href: "/app/messages", label: "Messages" },
  { href: "/app/inbox", label: "Inbox" },
  { href: "/app/feedback", label: "Feedback" },
  { href: "/app/support", label: "Support" },
  { href: "/app/choose-plan", label: "Choose plan" },
  { href: "/app", label: "Dashboard" },
];

const roleLabel: Record<string, string> = { owner: "Owner", receptionist: "Reception", doctor: "Doctor", superadmin: "Admin" };

/**
 * The bar over every desk page: where you are (with a breadcrumb for pages that belong to
 * Settings), the clinic's clock, a quick walk-in, alerts, and the profile menu.
 */
function PrescriptionHeading() {
  const params = useSearchParams();
  return (
    <div className="min-w-0">
      <h1 className="text-base font-semibold leading-tight tracking-tight sm:text-lg">
        {params.has("id") ? "Edit prescription" : "Add prescription"}
      </h1>
      <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">Save a reusable prescription without patient details.</p>
    </div>
  );
}

export function ClinicHeader({ onMenu }: { onMenu: () => void }) {
  const session = useQuery(sessionQuery);
  const pathname = usePathname();
  const clinic = session.data?.clinic;
  const clinicName = clinic?.name ?? "";
  const isLab = clinic?.kind === "lab";
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat = clinic?.dateFormat || "DD/MM/YYYY";
  const clock = useClinicClockLabel(timezone, dateFormat);
  const role = session.data?.role;
  const page = pages.find((item) => (item.href === "/app" ? pathname === "/app" : pathname === item.href || pathname.startsWith(`${item.href}/`)));
  // A doctor on their own profile sees "My profile", not the owner's "Doctors".
  const ownProfile = role === "doctor" && Boolean(session.data?.doctorId) && pathname.startsWith(`/app/doctors/${session.data?.doctorId}`);
  const rxEditor = pathname === "/app/rx-library/editor";
  const pageLabel = rxEditor ? "Prescription editor" : ownProfile ? "My profile" : isLab && page?.href === "/app/doctors" ? "Counters" : isLab && page?.href === "/app/team" ? "Team" : (page?.label ?? "Desk");
  // Walk-in follows the owner's Queue switch for reception and doctors, like the sidebar does.
  const canWalkIn = pathname !== "/app" && !isLab && Boolean(role) && role !== "collector" && role !== "superadmin" && canUse(session.data, "queue") && !pathname.startsWith("/app/walk-in");

  useEffect(() => {
    if (!clinicName) return;
    const next = `${clinicName} — ${pageLabel}`;
    const apply = () => {
      if (document.title !== next) document.title = next;
    };
    apply();
    const interval = window.setInterval(apply, 200);
    const stop = window.setTimeout(() => window.clearInterval(interval), 1200);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(stop);
    };
  }, [clinicName, pageLabel]);

  return (
    <header className={cn(rxEditor ? "min-h-16 py-2" : "h-16", "sticky top-0 z-30 flex w-full shrink-0 items-center border-b border-border/70 bg-card/90 backdrop-blur-xl supports-[backdrop-filter]:bg-card/80 print:hidden")}>
      <div className="flex h-full w-full min-w-0 items-center justify-between gap-2 px-3 sm:gap-3 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button className="grid size-9 shrink-0 place-items-center rounded-xl border border-border text-foreground hover:bg-muted md:hidden" type="button" aria-label="Open navigation menu" onClick={onMenu}>
            <Menu className="size-4" />
          </button>
          {rxEditor ? (
            <>
              <Link href="/app/rx-library" aria-label="Back to prescriptions" className="hidden size-9 shrink-0 place-items-center rounded-lg border border-border hover:bg-muted md:grid">
                <ChevronRight className="size-4 rotate-180" />
              </Link>
              <Suspense fallback={<span>Prescription editor</span>}><PrescriptionHeading /></Suspense>
            </>
          ) : <div className="min-w-0">
            {page?.parent ? (
              <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[11.5px] text-muted-foreground">
                <Link href={page.parent.href} className="hover:text-foreground hover:underline">
                  {page.parent.label}
                </Link>
                <ChevronRight className="size-3" />
              </nav>
            ) : null}
            <p className="truncate text-[17px] leading-tight font-semibold tracking-[-0.02em] text-foreground sm:text-lg" suppressHydrationWarning>
              {pageLabel}
            </p>
            {page?.parent ? null : (
              <p className="hidden truncate text-[11.5px] text-muted-foreground sm:block" suppressHydrationWarning>
                {clinicName}
                {clinic?.city ? ` · ${clinic.city}` : ""}
              </p>
            )}
          </div>}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {!rxEditor && <>
          <BranchSwitcher />
          <SetupProgressButton />
          <div className="hidden items-center gap-2 rounded-xl border border-border/70 bg-background px-3 py-2 lg:flex" title={`Clinic time (${timezone})`}>
            <Clock3 className="size-3.5 text-primary" />
            <p className="text-xs tabular-nums text-foreground" suppressHydrationWarning>
              {/* The server and the browser can be a minute apart; the browser's time wins. */}
              <span className="font-semibold" suppressHydrationWarning>
                {clock.time}
              </span>
              <span className="text-muted-foreground" suppressHydrationWarning>
                {" · "}
                {clock.date}
              </span>
            </p>
          </div>
          {canWalkIn ? (
            <Link
              href="/app/walk-in"
              aria-label="Add walk-in patient"
              className="hidden h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground shadow-brand transition-colors hover:bg-primary/90 sm:inline-flex"
            >
              <UserPlus className="size-4" />
              Walk-in
            </Link>
          ) : null}
          <InboxBell />
          </>}
          <ProfileMenu />
        </div>
      </div>
    </header>
  );
}

/** Avatar with the signed-in person's name; opens their links and Sign out. */
function ProfileMenu() {
  const session = useQuery(sessionQuery);
  const queryClient = useQueryClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const staffName = session.data?.name ?? "Staff";
  const role = session.data?.role;
  const clinic = session.data?.clinic;

  useEffect(() => {
    if (!open) return;
    const onMouse = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onMouse);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onMouse);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const items = [
    role === "doctor" && session.data?.doctorId ? { href: "/app/doctors/me", label: "My profile", icon: UserRound } : null,
    role === "owner" ? { href: "/app/settings#account", label: "My profile", icon: UserRound } : null,
  ].filter((item): item is { href: string; label: string; icon: typeof UserRound } => Boolean(item));

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Profile menu"
        className="flex items-center gap-2 rounded-xl p-1 transition-colors hover:bg-muted md:pr-2"
      >
        <span className="grid size-8 place-items-center rounded-full bg-linear-to-br from-primary to-[oklch(0.42_0.08_195)] text-[12px] font-bold text-primary-foreground" suppressHydrationWarning>
          {staffName.slice(0, 1).toUpperCase()}
        </span>
        <span className="hidden max-w-32 min-w-0 text-left xl:block">
          <span className="block truncate text-[12.5px] leading-tight font-semibold" suppressHydrationWarning>
            {staffName}
          </span>
          <span className="block truncate text-[11px] text-muted-foreground" suppressHydrationWarning>
            {role ? (roleLabel[role] ?? role) : ""}
          </span>
        </span>
        <ChevronDown className={cn("hidden size-3.5 text-muted-foreground transition-transform md:block", open && "rotate-180")} />
      </button>
      {open ? (
        <div role="menu" className="absolute top-full right-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-border/70 bg-popover p-1.5 shadow-pop">
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-semibold" suppressHydrationWarning>
              {staffName}
            </p>
            <p className="truncate text-xs text-muted-foreground" suppressHydrationWarning>
              {role ? (roleLabel[role] ?? role) : ""} · {clinic?.name}
            </p>
          </div>
          {items.length ? <div className="my-1 h-px bg-border/70" /> : null}
          {role === "receptionist" && <button type="button" role="menuitem" onClick={() => { setOpen(false); setProfileOpen(true); }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium hover:bg-muted">
            <UserRound className="size-4 text-muted-foreground" /> My profile
          </button>}
          {items.map((item) => (
            <Link key={item.href} role="menuitem" href={item.href} onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-foreground/80 hover:bg-muted hover:text-foreground">
              <item.icon className="size-4 text-muted-foreground" />
              {item.label}
            </Link>
          ))}
          <div className="my-1 h-px bg-border/70" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setConfirming(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-destructive hover:bg-destructive/8"
          >
            <LogOut className="size-4" />
            Sign out
          </button>
        </div>
      ) : null}
      {profileOpen && role === "receptionist" && <Modal open title="My profile" onClose={() => setProfileOpen(false)}>
        <dl className="grid gap-3 pb-4">
          {[["Name", staffName], ["Email", session.data?.email], ["Role", "Reception"], ["Clinic", clinic?.name]].map(([label, value]) =>
            <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>)}
        </dl>
        <p className="pb-4 text-sm text-muted-foreground">Ask the clinic owner to update your staff details.</p>
      </Modal>}
      <Modal open={confirming} title="Sign out of desk?" description={`Leave ${clinic?.name ?? "the clinic"}? The queue keeps running. You can sign back in anytime.`} onClose={() => setConfirming(false)}>
        <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="outline" type="button" onClick={() => setConfirming(false)}>
            Stay signed in
          </Button>
          <Button
            variant="destructive"
            type="button"
            onClick={async () => {
              setConfirming(false);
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
          </Button>
        </div>
      </Modal>
    </div>
  );
}
