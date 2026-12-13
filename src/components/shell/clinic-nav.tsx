"use client";

import { ClinicTurnLogo } from "@/components/brand/logo";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError, SIGN_OUT_FAILED, signOutOnServer } from "@/api/client";
import { toast } from "@/components/ui/toaster";
import { doctorShiftRangesOnDate, doctorsQuery, isDoctorOnLeave, setDoctorDuty } from "@/api/doctors/doctors.api";
import { useClinicToday } from "@/lib/clinic-clock";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import { useShell } from "@/components/shell/use-shell";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { canUse, type Permission } from "@/lib/permissions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Boxes,
  CalendarDays,
  ClipboardCheck,
  BookMarked,
  FlaskConical,
  Inbox,
  LayoutDashboard,
  LayoutList,
  LifeBuoy,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Pill,
  Settings,
  Star,
  Stethoscope,
  TestTube,
  UserCheck,
  UserPlus,
  Users,
  UsersRound,
  IndianRupee,
  ReceiptIndianRupee,
  TrendingDown,
  RotateCcw,
  ChevronDown,
  Headset,
  History,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from "react";

/** Ignore leftover Enter / ghost clicks right after login lands on the desk. */
const SIGN_OUT_ARM_MS = 800;

const emptySubscribe = () => () => {};

type Role = "owner" | "receptionist" | "doctor";

type NavLink = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** Colour for the icon when the link is not the open page (the WhatsApp green). */
  iconTint?: string;
  roles: Role[];
  /** When set, link only shows if that clinic plan flag is true (PLAN_LIMITS). */
  require?:
    "dedicatedWhatsApp" | "staffInbox" | "prioritySupport" | "googleReview";
  section: "today" | "patients" | "business";
  /** Only for clinics, or only for labs. Unset: both. */
  kind?: "clinic" | "lab";
  /** The name a lab sees for the same page. */
  labLabel?: string;
  /** Only when this specialty tool is on for the clinic (Settings → Care tools). */
  tool?: "plans" | "packages" | "pharmacy" | "attendance";
  /** The owner finds this page in Settings; other roles (who have no Settings) keep it here. */
  ownerInSettings?: boolean;
  /** Only for logins that write prescriptions (owner, doctor); no owner switch opens it to reception. */
  prescriberOnly?: boolean;
  /** Shown together under one dropdown when more than one of the group is visible. */
  group?: "money";
  /**
   * The owner's switch(es) for this page. For reception and doctor logins these decide, not
   * `roles` (the owner can give a page the role lacks); any one of several is enough.
   */
  permission?: Permission | Permission[];
  /**
   * Hide from these roles in the sidebar even when they have permission — they use another
   * page for the same job (e.g. doctor uses Doctor Desk instead of Queue + Walk-in).
   */
  excludeRoles?: Role[];
  /** Keep the route, but do not list it in the sidebar (header / in-page CTA is enough). */
  hideInSidebar?: boolean;
};

const GROUPS: Record<
  NonNullable<NavLink["group"]>,
  { label: string; icon: ComponentType<{ className?: string }> }
> = {
  money: { label: "Revenue", icon: IndianRupee },
};

const SECTIONS: Array<{
  id: NavLink["section"];
  label: string;
  labLabel?: string;
}> = [
  { id: "today", label: "Today" },
  { id: "patients", label: "Patients" },
  { id: "business", label: "Business", labLabel: "Lab" },
];

/**
 * The day's work only, kept short so it fits without scrolling. Setting up the clinic (doctors,
 * reception, hours, WhatsApp, plan) lives in Settings; the doctor's own profile is in the header.
 */
const links: NavLink[] = [
  {
    section: "today",
    href: "/app",
    label: "Dashboard",
    icon: LayoutDashboard,
    roles: ["owner", "receptionist", "doctor"],
  },
  {
    section: "today",
    href: "/app/queue",
    label: "Queue",
    icon: LayoutList,
    roles: ["owner", "receptionist", "doctor"],
    permission: "queue",
  },
  {
    section: "today",
    href: "/app/lab",
    label: "Samples",
    icon: FlaskConical,
    roles: ["owner", "receptionist"],
    kind: "lab",
  },
  {
    section: "today",
    href: "/app/walk-in",
    label: "Walk-in",
    icon: UserPlus,
    roles: ["owner", "receptionist", "doctor"],
    kind: "clinic",
    permission: "queue",
  },
  {
    section: "today",
    href: "/app/appointments",
    label: "Appointments",
    icon: CalendarDays,
    roles: ["owner", "receptionist", "doctor"],
    permission: "queue",
  },
  {
    section: "today",
    href: "/app/doctor",
    label: "Doctor Desk",
    icon: Stethoscope,
    roles: ["owner", "receptionist", "doctor"],
    kind: "clinic",
    permission: "doctorDesk",
  },
  {
    section: "today",
    href: "/app/rx-library",
    label: "Medicines & diagnoses",
    icon: BookMarked,
    roles: ["owner", "doctor"],
    kind: "clinic",
    permission: "doctorDesk",
    prescriberOnly: true,
  },
  {
    section: "today",
    href: "/app/plans",
    label: "Treatment plans",
    icon: ClipboardCheck,
    roles: ["owner", "receptionist", "doctor"],
    kind: "clinic",
    tool: "plans",
    permission: "plans",
  },

  {
    section: "patients",
    href: "/app/patients",
    label: "Patients",
    icon: Users,
    roles: ["owner", "receptionist", "doctor"],
    permission: "patients",
  },
  {
    section: "patients",
    href: "/app/history",
    label: "Visit history",
    icon: History,
    roles: ["owner", "receptionist", "doctor"],
    kind: "clinic",
    permission: "queue",
  },
  {
    section: "patients",
    href: "/app/messages",
    label: "Messages",
    icon: WhatsAppIcon,
    iconTint: "text-[#25D366]",
    roles: ["owner", "receptionist"],
    require: "dedicatedWhatsApp",
    permission: "messages",
  },
  {
    section: "patients",
    href: "/app/inbox",
    label: "Inbox",
    icon: Inbox,
    roles: ["owner", "receptionist"],
    require: "staffInbox",
    permission: "messages",
  },
  {
    section: "patients",
    href: "/app/feedback",
    label: "Feedback",
    icon: Star,
    roles: ["owner", "receptionist", "doctor"],
    require: "googleReview",
    ownerInSettings: true,
    permission: "feedback",
  },

  {
    section: "business",
    href: "/app/lab/tests",
    label: "Tests",
    icon: TestTube,
    roles: ["owner", "receptionist"],
    kind: "lab",
  },
  {
    section: "business",
    href: "/app/lab/referrals",
    label: "Referrals",
    icon: Stethoscope,
    roles: ["owner", "receptionist"],
    kind: "lab",
  },
  // Money pages, under one "Revenue" dropdown when more than one is open to this login.
  {
    section: "business",
    href: "/app/billing",
    label: "Billing",
    icon: ReceiptIndianRupee,
    roles: ["owner", "doctor"],
    kind: "clinic",
    group: "money",
    permission: "billing",
  },
  {
    section: "business",
    href: "/app/lost-revenue",
    label: "Lost revenue",
    icon: TrendingDown,
    roles: ["owner"],
    kind: "clinic",
    group: "money",
    permission: "reports",
    // Same job as Recall — open from Recall ("Ask back"); one Revenue nav item only.
    hideInSidebar: true,
  },
  {
    section: "business",
    href: "/app/recall",
    label: "Recall & ask-back",
    icon: RotateCcw,
    roles: ["owner"],
    kind: "clinic",
    group: "money",
    permission: "reports",
  },
  {
    section: "business",
    href: "/app/reports",
    label: "Reports",
    icon: BarChart3,
    roles: ["owner"],
    group: "money",
    permission: "reports",
  },
  {
    section: "business",
    href: "/app/pharmacy",
    label: "Pharmacy",
    icon: Pill,
    roles: ["owner", "receptionist", "doctor"],
    kind: "clinic",
    tool: "pharmacy",
    permission: "pharmacy",
  },
  {
    section: "business",
    href: "/app/packages",
    label: "Packages",
    icon: Boxes,
    roles: ["owner", "receptionist"],
    kind: "clinic",
    tool: "packages",
    ownerInSettings: true,
    permission: "packages",
  },
  {
    section: "business",
    href: "/app/referrals",
    label: "Referrals",
    icon: Stethoscope,
    roles: ["owner", "receptionist"],
    kind: "clinic",
    ownerInSettings: true,
    permission: "referrals",
  },
  {
    section: "business",
    href: "/app/attendance",
    label: "Attendance",
    icon: UserCheck,
    roles: ["owner", "receptionist", "doctor"],
    tool: "attendance",
    permission: "attendance",
  },
];

/** The people who work at the clinic, as one group that opens in the sidebar (owner only). */
const STAFF_LINKS = [
  {
    href: "/app/doctors",
    label: "Doctors",
    labLabel: "Counters",
    icon: Stethoscope,
  },
  {
    href: "/app/team",
    label: "Reception",
    labLabel: "Desk logins",
    icon: Headset,
  },
  {
    href: "/app/activity",
    label: "Activity log",
    labLabel: "Activity log",
    icon: History,
  },
];

function planLabel(plan?: string) {
  if (plan === "enterprise") return "Enterprise";
  if (plan === "pro") return "Pro";
  return "Starter";
}

const roleLabel: Record<string, string> = {
  owner: "Owner",
  receptionist: "Reception",
  doctor: "Doctor",
};

export function ClinicNav({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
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
  const isLab = clinic?.kind === "lab";
  const plan = clinic?.plan ?? "starter";
  const staffId = session.data?.id;
  const staffName = session.data?.name ?? "Staff";
  const myDoctor = doctors.data?.find((d) => d.id === session.data?.doctorId);
  const showDuty = role === "doctor" && Boolean(myDoctor);
  const onDuty = myDoctor?.onDuty !== false;
  // Today's OPD from the doctor's weekly hours and leave, under the duty switch.
  const clinicToday = useClinicToday(session.data?.clinic?.timezone ?? "Asia/Kolkata");
  const todayLine = !myDoctor
    ? ""
    : isDoctorOnLeave(myDoctor, clinicToday)
      ? "On leave today"
      : (() => {
          const ranges = doctorShiftRangesOnDate(myDoctor, clinicToday);
          if (!ranges.length) return "No OPD today";
          const t = (hhmm: string) => {
            const [h = 0, m = 0] = hhmm.split(":").map(Number);
            return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
          };
          return `OPD ${ranges.map((range) => `${t(range.startTime)}–${t(range.endTime)}`).join(", ")}`;
        })();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const setDuty = useMutation({
    // Duty only: off duty stops patients booking this doctor; the roster seat (isActive) is untouched.
    mutationFn: (nextOnDuty: boolean) => {
      if (!myDoctor) throw new Error("Doctor not found");
      if (myDoctor.onDuty === nextOnDuty)
        return Promise.resolve({ ok: true as const, onDuty: nextOnDuty });
      return setDoctorDuty(myDoctor.id, nextOnDuty);
    },
    onSuccess: async () => {
      setDutyError("");
      await invalidateDoctorRosterQueries(queryClient);
      // Going on duty marks today's attendance in.
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    },
    onError: (reason) =>
      setDutyError(
        reason instanceof ApiError
          ? reason.message
          : "Could not update duty status",
      ),
  });

  // Fresh login remounts the desk: never keep a confirm dialog, and block accidental open
  // from the Enter key that submitted the login form a moment earlier.
  useEffect(() => {
    setConfirming(false);
    deskArmedAt.current = Date.now() + SIGN_OUT_ARM_MS;
  }, [staffId]);

  const deskRole =
    mounted && role && role !== "superadmin" && role !== "collector"
      ? (role as Role)
      : null;
  const visible = deskRole
    ? links.filter((link) => {
        if (link.hideInSidebar) return false;
        if (link.excludeRoles?.includes(deskRole)) return false;
        if (link.prescriberOnly && deskRole === "receptionist") return false;
        if (link.permission && deskRole !== "owner") {
          // The owner's switches decide for reception and doctor logins.
          if (
            ![link.permission].flat().some((key) => canUse(session.data, key))
          )
            return false;
        } else {
          const solo =
            deskRole === "doctor" &&
            session.data?.soloDesk === true &&
            link.roles.includes("receptionist") &&
            link.href !== "/app/inbox";
          if (!link.roles.includes(deskRole) && !solo) return false;
        }
        if (link.kind && link.kind !== (clinic?.kind ?? "clinic")) return false;
        if (link.tool && !(clinic?.careTools ?? []).includes(link.tool))
          return false;
        if (link.ownerInSettings && deskRole === "owner") return false;
        if (link.require === "dedicatedWhatsApp")
          return clinic?.allowDedicatedWhatsApp === true;
        if (link.require === "staffInbox")
          return clinic?.allowStaffInbox === true;
        if (link.require === "prioritySupport")
          return clinic?.allowPrioritySupport === true;
        if (link.require === "googleReview")
          return clinic?.allowGoogleReview === true;
        return true;
      })
    : [];
  // A doctor's day starts at their own desk: put it first for them.
  if (deskRole === "doctor") {
    const desk = visible.findIndex((link) => link.href === "/app/doctor");
    if (desk > 0) visible.unshift(...visible.splice(desk, 1));
  }
  const clinicName = clinic?.name ?? "Clinic";
  const logoUrl = clinic?.logoUrl;
  const showSettings = deskRole === "owner";
  // A doctor's own settings: weekly hours, leave and profile.
  const myHoursHref = deskRole === "doctor" && session.data?.doctorId ? "/app/doctors/me" : null;
  const myHoursActive = Boolean(session.data?.doctorId && (pathname === "/app/doctors/me" || pathname.startsWith(`/app/doctors/${session.data.doctorId}/`)));
  const showSupport = Boolean(
    deskRole && deskRole !== "doctor" && clinic?.allowPrioritySupport,
  );

  const matches = (href: string) =>
    href === "/app"
      ? pathname === "/app"
      : pathname === href || pathname.startsWith(`${href}/`);
  const settingsActive = matches("/app/settings");
  const staffActive =
    STAFF_LINKS.some((link) => matches(link.href)) &&
    !pathname.startsWith("/app/doctors/me");
  // One dropdown open at a time: the one holding the open page, or the last one tapped.
  const activeGroup = staffActive
    ? "staff"
    : (visible.find((link) => link.group && matches(link.href))?.group ?? null);
  const [openGroup, setOpenGroup] = useState<string | null>(activeGroup);
  useEffect(() => {
    if (activeGroup) setOpenGroup(activeGroup);
  }, [activeGroup]);
  const toggleGroup = (id: string) => setOpenGroup((current) => (current === id ? null : id));

  function requestSignOut() {
    if (Date.now() < deskArmedAt.current) return;
    setConfirming(true);
  }

  async function signOut() {
    setConfirming(false);
    try {
      await signOutOnServer();
    } catch {
      toast.error(SIGN_OUT_FAILED);
      return;
    }
    queryClient.clear();
    router.replace("/login");
  }

  return (
    <>
      <aside
        data-clinic-nav
        data-open={open}
        aria-label="Clinic navigation"
        className={cn(
          "clinic-sidebar fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(272px,calc(100vw-44px))] flex-col overflow-hidden border-r border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)] text-sidebar-foreground transition-[transform,width] duration-200 ease-out md:visible md:static md:z-auto md:translate-x-0 md:pb-0 print:hidden",
          open ? "visible translate-x-0" : "invisible -translate-x-full",
          collapsed ? "md:w-[68px]" : "md:w-[232px]",
        )}
      >
        {/* Brand */}
        <div
          className={cn(
            "flex h-16 shrink-0 items-center gap-2 border-b border-sidebar-border px-3",
            collapsed && "md:justify-center md:px-2",
          )}
        >
          <Link
            href="/app"
            aria-label={clinicName}
            title={clinicName}
            className={cn(
              "flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden",
              collapsed && "md:hidden",
            )}
          >
            <BrandMark name={clinicName} logoUrl={logoUrl} />
            <span className="min-w-0">
              <span
                className="block truncate text-[14px] leading-tight font-semibold tracking-[-0.02em]"
                suppressHydrationWarning
              >
                {clinicName}
              </span>
              <span
                className="mt-0.5 block truncate text-[11px] text-muted-foreground"
                suppressHydrationWarning
              >
                {planLabel(plan)} plan
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "Open sidebar" : "Collapse sidebar"}
            title={collapsed ? "Open sidebar" : "Collapse sidebar"}
            className="hidden size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:grid"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-[17px]" />
            ) : (
              <PanelLeftClose className="size-[17px]" />
            )}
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

        <nav
          aria-label="Clinic pages"
          className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 py-2.5 [scrollbar-width:thin]"
        >
          {SECTIONS.map((section) => {
            const items = visible.filter((link) => link.section === section.id);
            if (items.length === 0) return null;
            return (
              <div key={section.id} className="flex flex-col gap-px">
                <p
                  className={cn(
                    "px-2.5 pb-1 text-[10.5px] font-semibold tracking-[0.08em] text-muted-foreground/75 uppercase",
                    collapsed && "md:hidden",
                  )}
                >
                  {isLab && section.labLabel ? section.labLabel : section.label}
                </p>
                {collapsed ? (
                  <span
                    className="mx-auto my-1 hidden h-px w-6 bg-border md:block"
                    aria-hidden
                  />
                ) : null}
                {items.map((link) => {
                  // The most specific link wins: Tests, not Samples, on /app/lab/tests.
                  const isActive = (row: NavLink) =>
                    matches(row.href) &&
                    !visible.some(
                      (other) =>
                        other.href.length > row.href.length &&
                        other.href.startsWith(`${row.href}/`) &&
                        matches(other.href),
                    );
                  const members = link.group
                    ? items.filter((row) => row.group === link.group)
                    : [];
                  if (members.length > 1) {
                    // The group is drawn once, where its first link would be.
                    if (members[0] !== link) return null;
                    const group = GROUPS[link.group!];
                    return (
                      <NavGroup
                        key={`group-${link.group}`}
                        open={openGroup === link.group}
                        onToggle={() => toggleGroup(link.group!)}
                        label={group.label}
                        icon={group.icon}
                        collapsed={collapsed}
                        active={members.some(isActive)}
                        links={members.map((row) => ({
                          href: row.href,
                          label:
                            isLab && row.labLabel ? row.labLabel : row.label,
                          icon: row.icon,
                          active: isActive(row),
                        }))}
                      />
                    );
                  }
                  return (
                    <NavItem
                      key={link.href}
                      href={link.href}
                      label={
                        isLab && link.labLabel ? link.labLabel : link.label
                      }
                      icon={link.icon}
                      iconTint={link.iconTint}
                      active={isActive(link)}
                      collapsed={collapsed}
                      prefetch={link.href === "/app" ? true : undefined}
                    />
                  );
                })}
              </div>
            );
          })}
          {deskRole === "owner" ? (
            <div className="flex flex-col gap-px">
              <p
                className={cn(
                  "px-2.5 pb-1 text-[10.5px] font-semibold tracking-[0.08em] text-muted-foreground/75 uppercase",
                  collapsed && "md:hidden",
                )}
              >
                Clinic
              </p>
              <NavGroup
                open={openGroup === "staff"}
                onToggle={() => toggleGroup("staff")}
                label="Staff"
                icon={UsersRound}
                collapsed={collapsed}
                active={staffActive}
                links={STAFF_LINKS.map((link) => ({
                  href: link.href,
                  label: isLab ? link.labLabel : link.label,
                  icon: link.icon,
                  active:
                    matches(link.href) &&
                    !pathname.startsWith("/app/doctors/me"),
                }))}
              />
            </div>
          ) : null}
        </nav>

        <div className="shrink-0 border-t border-sidebar-border px-2.5 py-2">
          {myHoursHref ? (
            <NavItem
              href={myHoursHref}
              label="My profile"
              icon={Settings}
              active={myHoursActive}
              collapsed={collapsed}
            />
          ) : null}
          {showSupport || showSettings ? (
            <div className="flex flex-col gap-px">
              {showSupport ? (
                <NavItem
                  href="/app/support"
                  label="Support"
                  icon={LifeBuoy}
                  active={matches("/app/support")}
                  collapsed={collapsed}
                />
              ) : null}
              {showSettings ? (
                <NavItem
                  href="/app/settings"
                  label="Settings"
                  icon={Settings}
                  active={settingsActive}
                  collapsed={collapsed}
                  prefetch
                />
              ) : null}
            </div>
          ) : null}

          {showDuty ? (
            <div
              className={cn(
                "mt-1.5 flex items-center gap-2 rounded-xl border px-2 py-1.5",
                onDuty
                  ? "border-success/25 bg-success/[0.06]"
                  : "border-destructive/25 bg-destructive/[0.06]",
                collapsed && "md:flex-col md:px-1",
              )}
              title={dutyError || (onDuty ? "Available" : "Away")}
            >
              <span
                className={cn(
                  "inline-flex min-w-0 flex-1 items-center text-[12px] font-semibold",
                  onDuty ? "text-success" : "text-destructive",
                  collapsed && "md:flex-none",
                )}
              >
                <span className={cn("min-w-0", collapsed && "md:hidden")}>
                  <span className="block truncate">{onDuty ? "On duty" : "Off duty"}</span>
                  {todayLine ? <span className="block truncate text-[10.5px] font-medium text-muted-foreground">{todayLine}</span> : null}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={onDuty}
                aria-label={onDuty ? "Go off duty" : "Go on duty"}
                disabled={setDuty.isPending}
                onClick={() => setDuty.mutate(!onDuty)}
                className={cn(
                  "relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-60",
                  onDuty ? "bg-success" : "bg-muted-foreground/30",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]",
                    onDuty ? "left-[18px]" : "left-0.5",
                  )}
                />
              </button>
            </div>
          ) : null}

          {/* Who is signed in, and sign out */}
          <div
            className={cn(
              "mt-1.5 flex items-center gap-2.5 rounded-xl px-1.5 py-1",
              collapsed && "md:flex-col md:gap-1 md:px-0",
            )}
          >
            <span
              className="grid size-8 shrink-0 place-items-center rounded-full bg-linear-to-br from-primary to-[oklch(0.42_0.08_195)] text-[12px] font-bold text-primary-foreground"
              aria-hidden
              suppressHydrationWarning
            >
              {staffName.slice(0, 1).toUpperCase()}
            </span>
            <span className={cn("min-w-0 flex-1", collapsed && "md:hidden")}>
              <span
                className="block truncate text-[12.5px] leading-tight font-semibold"
                suppressHydrationWarning
              >
                {staffName}
              </span>
              <span
                className="block truncate text-[11px] text-muted-foreground"
                suppressHydrationWarning
              >
                {role ? (roleLabel[role] ?? role) : ""}
              </span>
            </span>
            <button
              type="button"
              aria-label="Sign out"
              title="Sign out"
              onClick={requestSignOut}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </aside>
      <Modal
        open={confirming}
        title="Sign out of desk?"
        description={`Leave ${clinicName}? The queue keeps running. You can sign back in anytime.`}
        onClose={() => setConfirming(false)}
      >
        <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            type="button"
            onClick={() => setConfirming(false)}
          >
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

/** A sidebar dropdown: one row that opens to its pages. Open on its own while one of them is the page. */
function NavGroup({
  label,
  icon: Icon,
  links,
  active,
  collapsed,
  open,
  onToggle,
}: {
  /** Open or shut: the sidebar keeps one group open at a time. */
  open: boolean;
  onToggle: () => void;
  label: string;
  icon: ComponentType<{ className?: string }>;
  links: Array<{
    href: string;
    label: string;
    icon: ComponentType<{ className?: string }>;
    active: boolean;
  }>;
  active: boolean;
  collapsed: boolean;
}) {
  const router = useRouter();
  return (
    <>
      <button
        type="button"
        onClick={() =>
          collapsed ? router.push(links[0]!.href) : onToggle()
        }
        aria-expanded={open}
        title={label}
        className={cn(
          "group/nav flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors md:min-h-8 md:text-[13px]",
          collapsed && "md:justify-center md:px-0",
          active && !open
            ? "bg-primary/10 font-semibold text-primary"
            : "text-foreground/70 hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon
          className={cn(
            "size-4 shrink-0",
            active
              ? "text-primary"
              : "text-muted-foreground group-hover/nav:text-foreground",
          )}
        />
        <span
          className={cn("flex-1 truncate text-left", collapsed && "md:hidden")}
        >
          {label}
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 text-muted-foreground transition-transform",
            open && "rotate-180",
            collapsed && "md:hidden",
          )}
        />
      </button>
      {open ? (
        <div
          className={cn(
            "ml-[18px] flex flex-col gap-px border-l border-border pl-2",
            collapsed && "md:ml-0 md:border-0 md:pl-0",
          )}
        >
          {links.map((link) => (
            <NavItem
              key={link.href}
              href={link.href}
              label={link.label}
              icon={link.icon}
              active={link.active}
              collapsed={collapsed}
            />
          ))}
        </div>
      ) : null}
    </>
  );
}

function NavItem({
  href,
  label,
  icon: Icon,
  iconTint,
  active,
  collapsed,
  prefetch,
}: {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  iconTint?: string;
  active: boolean;
  collapsed: boolean;
  prefetch?: boolean;
}) {
  return (
    <Link
      href={href}
      prefetch={prefetch}
      aria-current={active ? "page" : undefined}
      title={label}
      className={cn(
        "group/nav relative flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:min-h-8 md:text-[13px]",
        collapsed && "md:justify-center md:px-0",
        active
          ? "bg-primary/10 font-semibold text-primary"
          : "text-foreground/70 hover:bg-muted hover:text-foreground",
      )}
    >
      {active ? (
        <span
          aria-hidden
          className="absolute inset-y-1.5 -left-2.5 w-[3px] rounded-r-full bg-primary"
        />
      ) : null}
      <Icon
        className={cn(
          "size-4 shrink-0",
          active
            ? "text-primary"
            : (iconTint ??
                "text-muted-foreground group-hover/nav:text-foreground"),
        )}
      />
      <span className={cn("truncate", collapsed && "md:hidden")}>{label}</span>
    </Link>
  );
}

function BrandMark({
  name,
  logoUrl,
}: {
  name: string;
  logoUrl?: string | null;
}) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={name}
        className="size-9 shrink-0 rounded-xl border border-border bg-card object-contain p-0.5"
      />
    );
  }
  return (
    <ClinicTurnLogo
      className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-emerald-600 via-teal-600 to-cyan-700 text-white shadow-brand"
      iconClassName="size-7"
    />
  );
}
