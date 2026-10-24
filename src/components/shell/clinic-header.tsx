"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { formatClinicLiveDate, formatClinicLiveTime } from "@/lib/dates";
import { useQuery } from "@tanstack/react-query";
import { InboxBell } from "@/features/inbox/inbox-bell";
import { Clock, Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

const pages = [
  { href: "/app/queue", label: "Queue" },
  { href: "/app/appointments", label: "Appointments" },
  { href: "/app/doctor", label: "Doctor Desk" },
  { href: "/app/patients", label: "Patients" },
  { href: "/app/doctors", label: "Doctors" },
  { href: "/app/settings", label: "Settings" },
  { href: "/app/messages", label: "Messages" },
  { href: "/app/inbox", label: "Inbox" },
  { href: "/app/support", label: "Support" },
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
  const now = useClockNow();
  const clinic = session.data?.clinic;
  const clinicName = clinic?.name ?? "";
  const address = clinic?.address?.trim() ?? "";
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat = clinic?.dateFormat || "DD/MM/YYYY";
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
    <header className="sticky top-0 z-30 flex h-16 w-full shrink-0 items-center border-b border-border bg-card">
      <div className="mx-auto flex h-full w-full min-w-0 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6 min-[1600px]:px-8">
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
            <p className="truncate text-sm font-semibold text-foreground sm:text-base" suppressHydrationWarning>
              {pageLabel}
            </p>
            <p className="truncate text-[11px] text-muted-foreground" suppressHydrationWarning>
              {clinicName || "Clinic"}
              {address ? ` · ${address}` : ""}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden items-center gap-2 sm:flex">
            <Clock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <p className="text-xs tabular-nums text-foreground" suppressHydrationWarning>
              <span className="font-medium">
                {now ? formatClinicLiveTime(now, timezone) : "--:--"}
              </span>
              <span className="hidden text-muted-foreground md:inline">
                {" · "}
                {now ? formatClinicLiveDate(now, timezone, dateFormat) : timezone}
              </span>
            </p>
          </div>

          <div className="hidden h-7 w-px bg-border sm:block" />

          <InboxBell />

          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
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

let cachedNow = new Date();

function subscribeToNow(callback: () => void) {
  cachedNow = new Date();
  const id = window.setInterval(() => {
    cachedNow = new Date();
    callback();
  }, 30_000);
  return () => window.clearInterval(id);
}

function getNowSnapshot() {
  return cachedNow;
}

function getServerSnapshot() {
  return null;
}

function useClockNow() {
  return useSyncExternalStore(subscribeToNow, getNowSnapshot, getServerSnapshot);
}
