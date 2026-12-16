"use client";

import { compactPanels, fixedWorkspace, scrollingWorkspace, workspaceFrame } from "@/components/shell/workspace-layout";
import { cn } from "@/lib/utils";
import dynamic from "next/dynamic";

import { GuidedTour } from "@/features/onboarding/guided-tour";
import { DutyPrompt } from "@/features/doctor/duty-prompt";
import { useClinicSync } from "@/features/sync/use-clinic-sync";
import { ProblemReporter } from "@/components/shell/problem-reporter";
import { useWarmPages } from "@/components/shell/use-warm-pages";
import { sessionQuery } from "@/api/auth/auth.api";
import { ClinicMobileNav } from "./clinic-mobile-nav";
import { ClinicHeader } from "@/components/shell/clinic-header";
import { ClinicNav } from "@/components/shell/clinic-nav";
import { PlanExpiryPop } from "@/components/shell/plan-expiry-pop";
import { WaitingAdminApproval } from "@/components/shell/waiting-admin-approval";
import { DoctorWaitingBanner } from "@/features/doctor/waiting-alert";
import { homeFor, mayOpenPage } from "@/lib/account-pages";
import { canUse } from "@/lib/permissions";
import { isOwnerRole } from "@/lib/roles";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

// Opened on demand: loaded when first shown, not with the page.
const PlanSeatPickerModal = dynamic(() => import("@/features/doctors/plan-seat-picker-modal").then((mod) => mod.PlanSeatPickerModal), { ssr: false });

export function ClinicShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [prevPath, setPrevPath] = useState(pathname);
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  // Lists refresh when their data changes, not on a timer.
  useClinicSync();
  useWarmPages();
  const role = session.data?.role;
  const owner = isOwnerRole(role);
  const waitingApproval = clinic?.requiresAdminApproval === true;
  const accountLabel = clinic?.kind === "lab" ? "Pathology Lab" : "clinic";

  if (prevPath !== pathname) {
    setPrevPath(pathname);
    setOpen(false);
  }

  // Each kind of account opens only its own pages: a clinic never a diagnostic lab's, a lab never a
  // clinic's, a dental lab never either (its layout already sends it away; this covers a stale session).
  const dentalLab = clinic?.kind === "dental_lab";
  const notHere = Boolean(clinic) && !mayOpenPage(clinic?.kind, pathname);
  useEffect(() => {
    if (notHere) router.replace(homeFor(clinic?.kind));
  }, [notHere, clinic?.kind, router]);

  useEffect(() => {
    // Registration accounts wait for admin before plan / setup.
    if (!owner || waitingApproval) return;
    if (clinic?.needsPlanChoice) router.replace("/onboarding/plan");
    else if (clinic?.setupStep) router.replace("/onboarding/setup");
  }, [owner, waitingApproval, clinic?.needsPlanChoice, clinic?.setupStep, pathname, router]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const drawer = document.querySelector<HTMLElement>(".clinic-sidebar");
    if (window.matchMedia("(max-width: 767px)").matches) {
      drawer?.querySelector<HTMLElement>('a[href], button:not([disabled])')?.focus();
    }
    function onKey(event: KeyboardEvent) {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (event.key === "Escape") setOpen(false);
      if (event.key === "Tab" && window.matchMedia("(max-width: 767px)").matches) {
        const controls = Array.from(drawer?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? [])
          .filter(el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden");
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [open]);

  // Nothing of a clinic's desk shows while a dental lab is sent to its own.
  if (dentalLab || notHere) return null;

  if (waitingApproval) {
    return (
      <WaitingAdminApproval
        accountName={clinic?.name ?? "Your account"}
        accountLabel={accountLabel}
        ownerName={session.data?.name}
        ownerEmail={session.data?.email}
        contact={clinic?.approvalContact}
        canEditProfile={owner}
      />
    );
  }

  return (
    <div data-clinic-workspace className="clinic-app flex h-dvh max-h-dvh min-h-0 w-full flex-1 overflow-hidden bg-background font-sans [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-ring [&_[role=button]:focus-visible]:outline-2 [&_[role=button]:focus-visible]:outline-offset-2 [&_[role=button]:focus-visible]:outline-ring [&_h1]:font-sans [&_h2]:font-sans [&_h3]:font-sans [&_h4]:font-sans [&_.font-display]:font-sans [&_input]:min-w-0 [&_input]:max-w-full [&_select]:min-w-0 [&_select]:max-w-full [&_textarea]:min-w-0 [&_textarea]:max-w-full print:h-auto print:overflow-visible">
      <ClinicNav open={open} onClose={() => setOpen(false)} />
      <GuidedTour />
      <DutyPrompt />
      <ProblemReporter />
      {open ? (
        <button className="fixed inset-0 z-40 bg-foreground/40 md:hidden" type="button" aria-label="Close menu" onClick={() => setOpen(false)} />
      ) : null}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <ClinicHeader onMenu={() => setOpen(true)} />
        {role === "doctor" && canUse(session.data, "doctorDesk") && <DoctorWaitingBanner />}

        {clinic?.status && clinic.status !== "active" && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-destructive/30 bg-destructive/15 px-3 py-2 text-xs font-medium text-destructive sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <ShieldAlert className="size-4 shrink-0 text-destructive animate-pulse" />
              <span className="truncate">
                <strong className="uppercase">Clinic {clinic.status}:</strong>{" "}
                {clinic.statusReason || "This clinic account is inactive or suspended. New bookings are paused."}
              </span>
            </div>
            <span className="shrink-0 rounded bg-destructive/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
              Locked
            </span>
          </div>
        )}

        {(clinic?.isTrialExpired || clinic?.subscriptionStatus === "past_due") && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-destructive/30 bg-destructive/15 px-3 py-2 text-xs font-medium text-destructive sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <ShieldAlert className="size-4 shrink-0 text-destructive animate-pulse" />
              <span className="truncate">
                <strong className="uppercase">Plan ended:</strong>{" "}
                {owner
                  ? "Ask ClinicTurn admin to approve 1 month or 1 year. Login stays locked until they approve."
                  : "Ask the clinic owner to contact ClinicTurn admin for plan approval."}
              </span>
            </div>
            {owner ? (
              <Link
                href="/app/settings"
                className="shrink-0 rounded-lg bg-destructive px-2.5 py-1 text-[11px] font-bold text-white shadow-xs transition-all hover:bg-destructive"
              >
                Choose plan →
              </Link>
            ) : (
              <span className="shrink-0 rounded bg-destructive/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                Owner action
              </span>
            )}
          </div>
        )}

        {clinic?.isDowngradedExceeded && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-warning/30 bg-warning/15 px-3 py-2 text-xs font-medium text-warning sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <AlertTriangle className="size-4 shrink-0 text-warning" />
              <span className="truncate">
                <strong className="uppercase">Plan downgraded to {clinic.plan}:</strong>{" "}
                {owner
                  ? `Choose which ${clinic.maxDoctors} seat${clinic.maxDoctors === 1 ? "" : "s"} stay active (${clinic.activeDoctorCount} currently active).`
                  : "Owner must choose which doctor seats stay active."}
              </span>
            </div>
            {owner ? (
              <Link
                href="/app/doctors"
                className="shrink-0 rounded-lg bg-warning/20 px-2.5 py-1 text-[11px] font-bold text-warning transition-colors hover:bg-warning/30"
              >
                Choose seats →
              </Link>
            ) : (
              <span className="shrink-0 rounded bg-warning/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                Owner action
              </span>
            )}
          </div>
        )}

        {clinic?.orgFrozen && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-warning/30 bg-warning/10 px-3 py-2 text-xs font-medium text-foreground sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <AlertTriangle className="size-4 shrink-0 text-warning" />
              <span className="truncate">
                <strong className="uppercase">Branch frozen:</strong>{" "}
                {owner
                  ? "This location is over your plan’s branch limit. Switch to another branch or upgrade — desk actions stay locked here."
                  : "This branch is frozen on the current plan. Ask the owner to switch or upgrade."}
              </span>
            </div>
            {owner ? (
              <Link
                href="/app/settings#branches"
                className="shrink-0 rounded-lg bg-warning px-2.5 py-1 text-[11px] font-bold text-warning-foreground shadow-xs transition-all hover:bg-warning/90"
              >
                Branches →
              </Link>
            ) : (
              <span className="shrink-0 rounded bg-warning/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-warning">
                Owner action
              </span>
            )}
          </div>
        )}

        <div
          data-app-scroll
          data-clinic-screen={pathname.split("/")[2] || "dashboard"}
          className={cn(
            workspaceFrame,
            compactPanels,
            "clinic-content",
            ["/app/settings", "/app/walk-in", "/app/rx-library/editor", "/app/appointments",
              "/app/patients", "/app/messages", "/app/inbox", "/app/support"].includes(pathname)
              ? fixedWorkspace
              : scrollingWorkspace,
          )}
        >
          {children}
        </div>
        <ClinicMobileNav onMenu={() => setOpen(true)} />
      </div>

      {owner ? <PlanSeatPickerModal /> : null}
      {clinic ? <PlanExpiryPop clinic={clinic} owner={owner} /> : null}
    </div>
  );
}
