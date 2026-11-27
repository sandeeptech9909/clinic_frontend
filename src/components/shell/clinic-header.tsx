"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { useClinicClockLabel } from "@/lib/clinic-clock";
import { useQuery } from "@tanstack/react-query";
import { InboxBell } from "@/features/inbox/inbox-bell";
import { BranchSwitcher } from "@/features/org/branch-switcher";
import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const pages = [
  { href: "/app/queue", label: "Queue" },
  { href: "/app/lab/tests", label: "Tests" },
  { href: "/app/lab/referrals", label: "Referrals" },
  { href: "/app/lab", label: "Samples" },
  { href: "/app/referrals", label: "Referrals" },
  { href: "/app/plans", label: "Treatment plans" },
  { href: "/app/pharmacy", label: "Pharmacy" },
  { href: "/app/packages", label: "Packages" },
  { href: "/app/attendance", label: "Attendance" },
  { href: "/app/walk-in", label: "Walk-in" },
  { href: "/app/appointments", label: "Appointments" },
  { href: "/app/doctor", label: "Doctor Desk" },
  { href: "/app/patients", label: "Patients" },
  { href: "/app/doctors/me", label: "My profile" },
  { href: "/app/doctors", label: "Doctors" },
  { href: "/app/settings", label: "Settings" },
  { href: "/app/reports", label: "Reports" },
  { href: "/app/messages", label: "Messages" },
  { href: "/app/inbox", label: "Inbox" },
  { href: "/app/feedback", label: "Feedback" },
  { href: "/app/support", label: "Support" },
  { href: "/app/team", label: "Reception" },
  { href: "/app/choose-plan", label: "Choose plan" },
  { href: "/app", label: "Dashboard" },
];

const roleLabel: Record<string, string> = {
  owner: "Owner",
  receptionist: "Reception",
  doctor: "Doctor",
  superadmin: "Admin",
};

export function ClinicHeader({ onMenu }: { onMenu: () => void }) {
  const session = useQuery(sessionQuery);
  const pathname = usePathname();
  const clinic = session.data?.clinic;
  const clinicName = clinic?.name ?? "";
  const address = clinic?.address?.trim() ?? "";
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat = clinic?.dateFormat || "DD/MM/YYYY";
  const clock = useClinicClockLabel(timezone, dateFormat);
  const staffName = session.data?.name ?? "Staff";
  const role = session.data?.role;
  const page = pages.find((item) =>
    item.href === "/app"
      ? pathname === "/app"
      : pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const pageLabel = page?.label ?? "Desk";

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
    <header className="sticky top-0 z-30 flex h-16 w-full shrink-0 items-center border-b border-border/70 bg-card/85 backdrop-blur-xl supports-[backdrop-filter]:bg-card/75">
      <div className="flex h-full w-full min-w-0 items-center justify-between gap-3 px-2 sm:px-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-foreground hover:bg-muted md:hidden"
            type="button"
            aria-label="Open navigation menu"
            onClick={onMenu}
          >
            <Menu className="size-4" />
          </button>

          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold tracking-[-0.02em] text-foreground sm:text-base" suppressHydrationWarning>
              {pageLabel}
            </p>
            <p className="truncate text-[11.5px] text-muted-foreground" suppressHydrationWarning>
              {clinicName || "Clinic"}
              {address ? ` · ${address}` : ""}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <BranchSwitcher />
          <div className="hidden items-center gap-2 rounded-full border border-border/80 bg-muted/50 px-3 py-1.5 sm:flex">
            <span aria-hidden className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-success/50 motion-reduce:hidden" />
              <span className="relative inline-flex size-2 rounded-full bg-success" />
            </span>
            <p className="text-xs tabular-nums text-foreground" suppressHydrationWarning>
              {/* The server and the browser can be a minute apart; the browser's time wins. */}
              <span className="font-medium" suppressHydrationWarning>
                {clock.time}
              </span>
              <span className="hidden text-muted-foreground md:inline" suppressHydrationWarning>
                {" · "}
                {clock.date}
              </span>
            </p>
          </div>

          <InboxBell />

          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-primary to-[oklch(0.42_0.08_195)] text-[13px] font-bold text-primary-foreground ring-2 ring-card shadow-brand">
              <span suppressHydrationWarning>{staffName.slice(0, 1)}</span>
            </span>
            <div className="hidden min-w-0 max-w-40 md:block">
              <p className="truncate text-xs font-semibold text-foreground" suppressHydrationWarning>
                {staffName}
              </p>
              <p className="truncate text-[11px] text-muted-foreground" suppressHydrationWarning>
                {role ? roleLabel[role] ?? role : "Staff"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
