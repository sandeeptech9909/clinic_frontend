"use client";

import { ClinicTurnLogo } from "@/components/brand/logo";
import { BuiltByMark } from "@/components/brand/built-by";
import { sessionQuery } from "@/api/auth/auth.api";
import { clearToken } from "@/api/client";
import { useShell } from "@/components/shell/use-shell";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  LayoutDashboard,
  LayoutList,
  LogOut,
  LifeBuoy,
  Inbox,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Stethoscope,
  UserRound,
  Users,
  Headset,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

type NavLink = {
  href: string;
  label: string;
  icon: typeof LayoutList;
  roles: Array<"owner" | "receptionist" | "doctor">;
  /** When set, link only shows if that clinic plan flag is true (PLAN_LIMITS). */
  require?: "dedicatedWhatsApp" | "staffInbox" | "prioritySupport";
};

const links: NavLink[] = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard, roles: ["owner", "receptionist", "doctor"] },
  { href: "/app/queue", label: "Queue", icon: LayoutList, roles: ["owner", "receptionist", "doctor"] },
  { href: "/app/appointments", label: "Appointments", icon: CalendarDays, roles: ["owner", "receptionist"] },
  { href: "/app/doctor", label: "Doctor Desk", icon: Stethoscope, roles: ["owner", "receptionist", "doctor"] },
  { href: "/app/patients", label: "Patients", icon: Users, roles: ["owner", "receptionist"] },
  { href: "/app/doctors", label: "Doctors", icon: UserRound, roles: ["owner"] },
  { href: "/app/team", label: "Reception", icon: Headset, roles: ["owner"] },
  { href: "/app/settings", label: "Settings", icon: Settings, roles: ["owner"] },
  {
    href: "/app/messages",
    label: "Messages",
    icon: MessageSquare,
    roles: ["owner", "receptionist"],
    require: "dedicatedWhatsApp",
  },
  {
    href: "/app/inbox",
    label: "Inbox",
    icon: Inbox,
    roles: ["owner", "receptionist"],
    require: "staffInbox",
  },
  {
    href: "/app/support",
    label: "Support",
    icon: LifeBuoy,
    roles: ["owner", "receptionist"],
    require: "prioritySupport",
  },
];

function planLabel(plan?: string) {
  if (plan === "enterprise") return "Enterprise";
  if (plan === "pro") return "Pro";
  return "Starter";
}

export function ClinicNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const session = useQuery(sessionQuery);
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { collapsed, toggle } = useShell();
  const [confirming, setConfirming] = useState(false);
  const role = session.data?.role;
  const clinic = session.data?.clinic;
  const plan = clinic?.plan ?? "starter";
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const visible =
    mounted && role && role !== "superadmin"
      ? links.filter((link) => {
          if (!link.roles.includes(role)) return false;
          if (link.require === "dedicatedWhatsApp") return clinic?.allowDedicatedWhatsApp === true;
          if (link.require === "staffInbox") return clinic?.allowStaffInbox === true;
          if (link.require === "prioritySupport") return clinic?.allowPrioritySupport === true;
          return true;
        })
      : [];
  const clinicName = session.data?.clinic?.name ?? "Clinic";
  const logoUrl = session.data?.clinic?.logoUrl;

  function signOut() {
    clearToken();
    queryClient.clear();
    router.replace("/login");
  }

  return (
    <>
      <aside
        data-open={open}
        aria-label="Clinic navigation"
        className={cn(
          "clinic-sidebar fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(288px,calc(100vw-44px))] flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[transform,width] duration-200 ease-out pb-[env(safe-area-inset-bottom)] md:pb-0 md:visible print:hidden md:static md:z-auto md:translate-x-0",
          open ? "visible translate-x-0" : "invisible -translate-x-full",
          collapsed ? "md:w-18" : "md:w-64",
        )}
      >
        {collapsed ? (
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-3.5 md:justify-center md:px-2">
            <button
              type="button"
              onClick={toggle}
              aria-label="Open sidebar"
              title="Open sidebar"
              className="hidden size-9 place-items-center rounded-lg border border-border text-foreground hover:bg-muted md:grid"
            >
              <PanelLeftOpen className="size-4" />
            </button>
            <Link href="/app" aria-label={clinicName} className="flex min-w-0 items-center gap-2.5 overflow-hidden md:hidden">
              <BrandMark name={clinicName} logoUrl={logoUrl} />
              <BrandCopy name={clinicName} plan={plan} />
            </Link>
            <button
              className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted md:hidden"
              type="button"
              aria-label="Close menu"
              onClick={onClose}
            >
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border px-3.5">
            <Link href="/app" aria-label={clinicName} className="flex min-w-0 items-center gap-2.5 overflow-hidden" title={clinicName}>
              <BrandMark name={clinicName} logoUrl={logoUrl} />
              <BrandCopy name={clinicName} plan={plan} />
            </Link>
            <button
              className="hidden size-8 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-foreground md:grid"
              type="button"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              onClick={toggle}
            >
              <PanelLeftClose className="size-4" />
            </button>
            <button
              className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted md:hidden"
              type="button"
              aria-label="Close menu"
              onClick={onClose}
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        <nav aria-label="Clinic pages" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
          {visible.map((link) => {
            const active = link.href === "/app" ? pathname === "/app" : pathname === link.href || pathname.startsWith(`${link.href}/`);
            const Icon = link.icon;
            // Partial Prefetching: default Link prefetches the App Shell.
            // Live desk routes stay on default (no prefetch={true}) so uncached queue/inbox stream fresh.
            return (
              <Link
                key={link.href}
                href={link.href}
                prefetch={link.href === "/app" || link.href === "/app/settings" || link.href === "/app/doctors" ? true : undefined}
                aria-current={active ? "page" : undefined}
                title={link.label}
                className={cn(
                  "relative flex min-h-11 items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-sm font-medium transition-colors md:min-h-[42px] md:text-[13px] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
                  collapsed && "md:justify-center md:px-0",
                  active
                    ? "bg-primary/10 font-semibold text-primary ring-1 ring-inset ring-primary/10"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span className={cn("truncate", collapsed && "md:hidden")}>{link.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-sidebar-border p-2.5">
          <div className={cn("mb-1.5", collapsed && "md:flex md:justify-center")}>
            <BuiltByMark
              detailsClassName={cn(collapsed && "md:hidden")}
              className={cn(collapsed && "md:size-9 md:justify-center md:gap-0 md:p-0")}
            />
          </div>
          <button
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
              collapsed && "md:justify-center md:px-0",
            )}
            type="button"
            aria-label="Sign out"
            onClick={() => setConfirming(true)}
          >
            <LogOut className="size-4 shrink-0" />
            <span className={cn("truncate", collapsed && "md:hidden")}>Sign out</span>
          </button>
        </div>
      </aside>
      <Modal
        open={confirming}
        title="Sign out of desk?"
        description={`Leave ${clinicName}? The queue keeps running. You can sign back in anytime.`}
        onClose={() => setConfirming(false)}
      >
        <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="outline" type="button" onClick={() => setConfirming(false)}>
            Stay signed in
          </Button>
          <Button variant="destructive" type="button" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </Modal>
    </>
  );
}

function BrandMark({ name, logoUrl }: { name: string; logoUrl?: string | null }) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={name}
        className="size-9 shrink-0 rounded-lg border border-border object-contain bg-card p-0.5"
      />
    );
  }
  return <ClinicTurnLogo className="size-9 shrink-0 rounded-lg" iconClassName="size-4" />;
}

function BrandCopy({ name, plan }: { name: string; plan: string }) {
  return (
    <span className="min-w-0 overflow-hidden">
      <span className="block truncate text-sm font-semibold leading-tight" suppressHydrationWarning>
        {name}
      </span>
      <span className="mt-0.5 block truncate text-[11px] text-muted-foreground" suppressHydrationWarning>
        {planLabel(plan)} plan
      </span>
    </span>
  );
}
