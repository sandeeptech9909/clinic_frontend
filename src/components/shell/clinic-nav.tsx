"use client";

import { ClinicTurnLogo } from "@/components/brand/logo";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError, clearToken } from "@/api/client";
import { doctorsQuery, setDoctorDuty } from "@/api/doctors/doctors.api";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import { useShell } from "@/components/shell/use-shell";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  LayoutDashboard,
  LayoutList,
  LogOut,
  LifeBuoy,
  Star,
  Inbox,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Stethoscope,
  UserPlus,
  UserRound,
  Users,
  Headset,
  X,
  BarChart3,
  FlaskConical,
  TestTube,
  Boxes,
  ClipboardCheck,
  Pill,
  UserCheck,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";

/** Ignore leftover Enter / ghost clicks right after login lands on the desk. */
const SIGN_OUT_ARM_MS = 800;

const emptySubscribe = () => () => {};

type NavLink = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** Colour for the icon when the link is not the open page (the WhatsApp green). */
  iconTint?: string;
  roles: Array<"owner" | "receptionist" | "doctor">;
  /** When set, link only shows if that clinic plan flag is true (PLAN_LIMITS). */
  require?: "dedicatedWhatsApp" | "staffInbox" | "prioritySupport" | "googleReview";
  section: "today" | "patients" | "clinic";
  /** Only for clinics, or only for labs. Unset: both. */
  kind?: "clinic" | "lab";
  /** The name a lab sees for the same page. */
  labLabel?: string;
  /** Only when this specialty tool is on for the clinic (Settings → Care tools). */
  tool?: "plans" | "packages" | "pharmacy" | "attendance";
};

const SECTIONS: Array<{ id: NavLink["section"]; label: string }> = [
  { id: "today", label: "Today" },
  { id: "patients", label: "Patients" },
  { id: "clinic", label: "Clinic" },
];

const links: NavLink[] = [
  { section: "today", href: "/app", label: "Dashboard", icon: LayoutDashboard, roles: ["owner", "receptionist", "doctor"] },
  { section: "today", href: "/app/queue", label: "Queue", icon: LayoutList, roles: ["owner", "receptionist", "doctor"] },
  { section: "today", href: "/app/lab", label: "Samples", icon: FlaskConical, roles: ["owner", "receptionist"], kind: "lab" },
  { section: "today", href: "/app/walk-in", label: "Walk-in", icon: UserPlus, roles: ["owner", "receptionist", "doctor"], kind: "clinic" },
  { section: "today", href: "/app/appointments", label: "Appointments", icon: CalendarDays, roles: ["owner", "receptionist", "doctor"] },
  { section: "today", href: "/app/doctor", label: "Doctor Desk", icon: Stethoscope, roles: ["owner", "receptionist", "doctor"], kind: "clinic" },
  { section: "patients", href: "/app/patients", label: "Patients", icon: Users, roles: ["owner", "receptionist", "doctor"] },
  { section: "clinic", href: "/app/lab/tests", label: "Tests", icon: TestTube, roles: ["owner", "receptionist"], kind: "lab" },
  { section: "clinic", href: "/app/lab/referrals", label: "Referrals", icon: Stethoscope, roles: ["owner", "receptionist"], kind: "lab" },
  { section: "clinic", href: "/app/referrals", label: "Referrals", icon: Stethoscope, roles: ["owner", "receptionist"], kind: "clinic" },
  { section: "clinic", href: "/app/doctors", label: "Doctors", labLabel: "Counters", icon: UserRound, roles: ["owner"] },
  { section: "clinic", href: "/app/doctors/me", label: "My profile", icon: UserRound, roles: ["doctor"] },
  { section: "clinic", href: "/app/team", label: "Reception", labLabel: "Team", icon: Headset, roles: ["owner"] },
  { section: "today", href: "/app/plans", label: "Treatment plans", icon: ClipboardCheck, roles: ["owner", "receptionist", "doctor"], kind: "clinic", tool: "plans" },
  { section: "patients", href: "/app/pharmacy", label: "Pharmacy", icon: Pill, roles: ["owner", "receptionist", "doctor"], kind: "clinic", tool: "pharmacy" },
  { section: "patients", href: "/app/packages", label: "Packages", icon: Boxes, roles: ["owner", "receptionist"], kind: "clinic", tool: "packages" },
  { section: "clinic", href: "/app/attendance", label: "Attendance", icon: UserCheck, roles: ["owner", "receptionist", "doctor"], tool: "attendance" },
  { section: "clinic", href: "/app/reports", label: "Reports", icon: BarChart3, roles: ["owner"] },
  { section: "clinic", href: "/app/settings", label: "Settings", icon: Settings, roles: ["owner"] },
  {
    section: "patients",
    href: "/app/messages",
    label: "Messages",
    icon: WhatsAppIcon,
    iconTint: "text-[#25D366]",
    roles: ["owner", "receptionist"],
    require: "dedicatedWhatsApp",
  },
  {
    section: "patients",
    href: "/app/inbox",
    label: "Inbox",
    icon: Inbox,
    roles: ["owner", "receptionist"],
    require: "staffInbox",
  },
  {
    section: "patients",
    href: "/app/feedback",
    label: "Feedback",
    icon: Star,
    roles: ["owner", "receptionist", "doctor"],
    require: "googleReview",
  },
  {
    section: "clinic",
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
  const doctors = useQuery(doctorsQuery);
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { collapsed, toggle } = useShell();
  const [confirming, setConfirming] = useState(false);
  const [dutyError, setDutyError] = useState("");
  const deskArmedAt = useRef(0);
  const role = session.data?.role;
  const clinic = session.data?.clinic;
  const plan = clinic?.plan ?? "starter";
  const staffId = session.data?.id;
  const myDoctor = doctors.data?.find((d) => d.id === session.data?.doctorId);
  const showDuty = role === "doctor" && Boolean(myDoctor);
  const onDuty = myDoctor?.onDuty !== false;
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const setDuty = useMutation({
    // Duty only: off duty stops patients booking this doctor; the roster seat (isActive) is untouched.
    mutationFn: (nextOnDuty: boolean) => {
      if (!myDoctor) throw new Error("Doctor not found");
      if (myDoctor.onDuty === nextOnDuty) return Promise.resolve({ ok: true as const, onDuty: nextOnDuty });
      return setDoctorDuty(myDoctor.id, nextOnDuty);
    },
    onSuccess: async () => {
      setDutyError("");
      await invalidateDoctorRosterQueries(queryClient);
    },
    onError: (reason) =>
      setDutyError(reason instanceof ApiError ? reason.message : "Could not update duty status"),
  });

  // Fresh login remounts the desk: never keep a confirm dialog, and block accidental open
  // from the Enter key that submitted the login form a moment earlier.
  useEffect(() => {
    setConfirming(false);
    deskArmedAt.current = Date.now() + SIGN_OUT_ARM_MS;
  }, [staffId]);
  const visible =
    mounted && role && role !== "superadmin" && role !== "collector"
      ? links.filter((link) => {
          const solo = role === "doctor" && session.data?.soloDesk === true && link.roles.includes("receptionist") && link.href !== "/app/inbox";
          if (!link.roles.includes(role) && !solo) return false;
          if (link.kind && link.kind !== (clinic?.kind ?? "clinic")) return false;
          if (link.tool && !(clinic?.careTools ?? []).includes(link.tool)) return false;
          if (link.require === "dedicatedWhatsApp") return clinic?.allowDedicatedWhatsApp === true;
          if (link.require === "staffInbox") return clinic?.allowStaffInbox === true;
          if (link.require === "prioritySupport") return clinic?.allowPrioritySupport === true;
          if (link.require === "googleReview") return clinic?.allowGoogleReview === true;
          return true;
        })
      : [];
  // A doctor's day starts at their own desk: put it first for them.
  if (role === "doctor") {
    const desk = visible.findIndex((link) => link.href === "/app/doctor");
    if (desk > 0) visible.unshift(...visible.splice(desk, 1));
  }
  const clinicName = session.data?.clinic?.name ?? "Clinic";
  const logoUrl = session.data?.clinic?.logoUrl;

  function requestSignOut() {
    if (Date.now() < deskArmedAt.current) return;
    setConfirming(true);
  }

  function signOut() {
    setConfirming(false);
    clearToken();
    queryClient.clear();
    router.replace("/login");
  }

  return (
    <>
      <aside data-clinic-nav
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

        <nav aria-label="Clinic pages" className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
          {SECTIONS.map((section) => {
            const items = visible.filter((link) => link.section === section.id);
            if (items.length === 0) return null;
            return (
              <div key={section.id} className="flex flex-col gap-0.5">
                <p
                  className={cn(
                    "px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/70",
                    collapsed && "md:hidden",
                  )}
                >
                  {clinic?.kind === "lab" && section.id === "clinic" ? "Lab" : section.label}
                </p>
                {items.map((link) => {
                  const matches = (href: string) => (href === "/app" ? pathname === "/app" : pathname === href || pathname.startsWith(`${href}/`));
                  // The most specific link wins: Tests, not Samples, on /app/lab/tests.
                  const active = matches(link.href) && !visible.some((other) => other.href.length > link.href.length && other.href.startsWith(`${link.href}/`) && matches(other.href));
                  const Icon = link.icon;
                  // Partial Prefetching: default Link prefetches the App Shell.
                  // Live desk routes stay on default (no prefetch={true}) so uncached queue/inbox stream fresh.
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      prefetch={link.href === "/app" || link.href === "/app/settings" || link.href === "/app/doctors" ? true : undefined}
                      aria-current={active ? "page" : undefined}
                      title={clinic?.kind === "lab" && link.labLabel ? link.labLabel : link.label}
                      className={cn(
                        "group/nav relative flex min-h-11 items-center gap-3 rounded-[10px] px-2.5 py-2 text-sm font-medium transition-colors md:min-h-10 md:text-[13.5px] focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2",
                        collapsed && "md:justify-center md:px-0",
                        active
                          ? "bg-primary/10 font-semibold text-primary"
                          : "text-foreground/70 hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {active ? <span aria-hidden="true" className="absolute inset-y-2 -left-3 w-[3px] rounded-r-full bg-primary" /> : null}
                      <span
                        className={cn(
                          "grid size-7 shrink-0 place-items-center rounded-lg transition-colors",
                          active ? "bg-primary text-primary-foreground shadow-brand" : (link.iconTint ?? "text-muted-foreground group-hover/nav:text-foreground"),
                        )}
                      >
                        <Icon className={cn("size-[15px]", link.iconTint && !active && "size-4")} />
                      </span>
                      <span className={cn("truncate", collapsed && "md:hidden")}>{clinic?.kind === "lab" && link.labLabel ? link.labLabel : link.label}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {showDuty ? (
          <div
            className={cn("shrink-0 border-t border-sidebar-border px-2.5 pt-2.5 pb-2", collapsed && "md:px-1.5")}
            title={dutyError || undefined}
          >
            {/* Expanded status card */}
            <div
              className={cn(
                "rounded-xl border p-2",
                onDuty ? "border-success/25 bg-success/[0.06]" : "border-destructive/25 bg-destructive/[0.06]",
                collapsed && "md:hidden",
              )}
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 px-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Status
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                    onDuty ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive",
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      onDuty ? "bg-success" : "bg-destructive",
                      onDuty && "animate-pulse",
                    )}
                  />
                  {onDuty ? "Available" : "Away"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1" role="group" aria-label="Duty status">
                <button
                  type="button"
                  aria-pressed={onDuty}
                  disabled={setDuty.isPending || onDuty}
                  onClick={() => setDuty.mutate(true)}
                  className={cn(
                    "h-8 rounded-lg text-[11px] font-bold transition-colors",
                    onDuty
                      ? "bg-success text-white shadow-xs"
                      : "border border-border/70 bg-card text-muted-foreground hover:border-success/40 hover:text-success",
                  )}
                >
                  On duty
                </button>
                <button
                  type="button"
                  aria-pressed={!onDuty}
                  disabled={setDuty.isPending || !onDuty}
                  onClick={() => setDuty.mutate(false)}
                  className={cn(
                    "h-8 rounded-lg text-[11px] font-bold transition-colors",
                    !onDuty
                      ? "bg-destructive text-white shadow-xs"
                      : "border border-border/70 bg-card text-muted-foreground hover:border-destructive/40 hover:text-destructive",
                  )}
                >
                  Off duty
                </button>
              </div>
            </div>

            {/* Collapsed band: status + On/Off still usable */}
            <div
              className={cn(
                "hidden",
                collapsed && "md:flex md:flex-col md:items-stretch md:gap-1",
              )}
              role="group"
              aria-label="Duty status"
            >
              <div
                className={cn(
                  "flex flex-col items-center gap-1 rounded-lg border px-1 py-1.5",
                  onDuty ? "border-success/25 bg-success/[0.06]" : "border-destructive/25 bg-destructive/[0.06]",
                )}
                title={onDuty ? "Available" : "Away"}
              >
                <span
                  className={cn(
                    "size-2 rounded-full",
                    onDuty ? "bg-success animate-pulse" : "bg-destructive",
                  )}
                  aria-hidden
                />
                <span
                  className={cn(
                    "text-[9px] font-bold leading-none",
                    onDuty ? "text-success" : "text-destructive",
                  )}
                >
                  {onDuty ? "On" : "Off"}
                </span>
              </div>
              <button
                type="button"
                aria-label="On duty"
                aria-pressed={onDuty}
                title="On duty"
                disabled={setDuty.isPending || onDuty}
                onClick={() => setDuty.mutate(true)}
                className={cn(
                  "flex h-8 items-center justify-center rounded-lg text-[10px] font-bold transition-colors",
                  onDuty
                    ? "bg-success text-white shadow-xs"
                    : "border border-border/70 bg-card text-muted-foreground hover:border-success/40 hover:text-success",
                )}
              >
                On
              </button>
              <button
                type="button"
                aria-label="Off duty"
                aria-pressed={!onDuty}
                title="Off duty"
                disabled={setDuty.isPending || !onDuty}
                onClick={() => setDuty.mutate(false)}
                className={cn(
                  "flex h-8 items-center justify-center rounded-lg text-[10px] font-bold transition-colors",
                  !onDuty
                    ? "bg-destructive text-white shadow-xs"
                    : "border border-border/70 bg-card text-muted-foreground hover:border-destructive/40 hover:text-destructive",
                )}
              >
                Off
              </button>
            </div>
          </div>
        ) : null}

        <div className="shrink-0 border-t border-sidebar-border p-2.5">
          <button
            className={cn(
              "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              collapsed && "md:justify-center md:px-0",
            )}
            type="button"
            aria-label="Sign out"
            onClick={requestSignOut}
          >
            <LogOut className="size-3.5 shrink-0" />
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
      <span className="block truncate text-[14px] font-bold leading-tight tracking-[-0.02em]" suppressHydrationWarning>
        {name}
      </span>
      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-primary/10 px-1.5 py-px text-[10px] font-semibold text-primary" suppressHydrationWarning>
        {planLabel(plan)} plan
      </span>
    </span>
  );
}
