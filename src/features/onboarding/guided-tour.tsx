"use client";

import { Button } from "@/components/ui/button";
import { sessionQuery } from "@/api/auth/auth.api";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { isTourDone, useOnboardingHydrated, useOnboardingStore } from "@/stores/onboarding-store";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type Step = {
  /** Path, optionally with `#settings-tab`. Null = welcome card only. */
  href: string | null;
  title: string;
  body: string;
  /** Who sees this step. Missing = every role that can open the href. */
  roles?: Array<"owner" | "receptionist" | "doctor">;
};

/**
 * Full first-login tour: every desk page, then every Settings section (owners).
 * Pages a role cannot open are skipped automatically.
 */
const STEPS: Step[] = [
  {
    href: null,
    title: "Welcome to ClinicTurn",
    body: "A quick tour of the whole desk — Today’s queue, bookings, doctors, and Settings. You can skip anytime and restart from the dashboard checklist.",
  },
  {
    href: "/app",
    title: "Dashboard",
    body: "Morning overview: waiting, in room, and done. Start a walk-in or jump into the live queue from here.",
  },
  {
    href: "/app/queue",
    title: "Queue",
    body: "Live line per doctor. Call next, mark arrived, hold, or transfer. Patients get turn alerts on WhatsApp.",
  },
  {
    href: "/app/walk-in",
    title: "Walk-in",
    body: "Front-desk token for someone standing here now. Uses the doctor’s OPD hours (or an active queue after hours). Print the slip when done.",
  },
  {
    href: "/app/appointments",
    title: "Appointments",
    body: "Book or move future visits with time slots. Clinic closed / holiday days block booking; the patient gets every change on WhatsApp.",
  },
  {
    href: "/app/doctor",
    title: "Doctor Desk",
    body: "Doctor’s screen: call next, vitals, prescription, and collect a pending fee. Waiting list stays front and centre.",
  },
  {
    href: "/app/patients",
    title: "Patients",
    body: "Everyone on file. Look up by WhatsApp number, register a new person, then book or issue a token.",
  },
  {
    href: "/app/messages",
    title: "Messages",
    body: "WhatsApp thread with patients (dedicated line plans). Reply within 24 hours from the desk.",
    roles: ["owner", "receptionist"],
  },
  {
    href: "/app/inbox",
    title: "Inbox",
    body: "Alerts that need a person: late replies, support, leave notices. Keep this clear each morning.",
    roles: ["owner", "receptionist"],
  },
  {
    href: "/app/doctors",
    title: "Doctors",
    body: "In the sidebar under Staff. Add doctors, weekly OPD hours (inside clinic hours), leave calendar, fees, and duty switch. No doctor hours → no bookings.",
    roles: ["owner"],
  },
  {
    href: "/app/doctors/me",
    title: "My profile",
    body: "Open it from your name at the top right. Your details, weekly hours, and leave. Use On duty in the sidebar — off duty, patients cannot book you on WhatsApp or the QR.",
    roles: ["doctor"],
  },
  {
    href: "/app/team",
    title: "Reception",
    body: "In the sidebar under Staff. Give the front desk their own login. They run queue and bookings; they cannot change plan or clinic settings.",
    roles: ["owner"],
  },
  {
    href: "/app/reports",
    title: "Reports",
    body: "Visit counts, walk-ins vs bookings, and collections — useful for the owner’s end-of-day check.",
    roles: ["owner"],
  },
  {
    href: "/app/support",
    title: "Support",
    body: "Priority help from ClinicTurn (Enterprise). Open a ticket when something blocks the desk.",
    roles: ["owner", "receptionist"],
  },
  // —— Settings (owner): every tab ——
  {
    href: "/app/settings#profile",
    title: "Settings · Profile",
    body: "Clinic name, phone, specialties, address, maps, logo, and facilities — what patients see on WhatsApp and slips.",
    roles: ["owner"],
  },
  {
    href: "/app/settings#hours",
    title: "Settings · Clinic hours",
    body: "Weekly open days like Google Business hours. Closed days block all doctor bookings. Set this before doctor OPD hours.",
    roles: ["owner"],
  },
  {
    href: "/app/settings#holidays",
    title: "Settings · Holidays",
    body: "Future closed days, half-days, or custom hours. Overrides the weekly schedule for that date only.",
    roles: ["owner"],
  },
  {
    href: "/app/settings#whatsapp",
    title: "Settings · WhatsApp",
    body: "Shared ClinicTurn line or your own Pro number. Confirm the display number so booking links and tickets reach patients.",
    roles: ["owner"],
  },
  {
    href: "/app/settings#payments",
    title: "Settings · Payments",
    body: "Desk UPI ID for QR collection, and the default walk-in payment status (free / pending / paid).",
    roles: ["owner"],
  },
  {
    href: "/app/settings#booking",
    title: "Settings · Booking QR",
    body: "Download or print the patient booking QR for reception. Patients scan, pick doctor and day, and get the token on WhatsApp.",
    roles: ["owner"],
  },
  {
    href: "/app/settings#whatsapp-credits",
    title: "Settings · Credits",
    body: "WhatsApp message balance. Top up when the desk is busy so confirmations and turn alerts keep sending.",
    roles: ["owner"],
  },
  {
    href: "/app/settings#whatsapp-messages",
    title: "Settings · Auto messages",
    body: "Reminders, missed-visit notices, and other automations. Turn on what your clinic wants — they respect quiet hours.",
    roles: ["owner"],
  },
  {
    href: "/app/settings#account",
    title: "Settings · Account",
    body: "Who is signed in on this desk — your name and role.",
    roles: ["owner"],
  },
  {
    href: "/app/settings#password",
    title: "Settings · Password",
    body: "Change your login password. After a password change, other open desks sign out for safety.",
    roles: ["owner"],
  },
  {
    href: "/app/settings#plan",
    title: "Settings · Plan",
    body: "Starter / Pro / Enterprise seats and billing. Upgrade when you need more doctors, reception, or your own WhatsApp.",
    roles: ["owner"],
  },
];

const EVENT = "clinicturn:start-tour";

function pathOnly(href: string) {
  return href.split("#")[0] || href;
}

function hashOnly(href: string) {
  const i = href.indexOf("#");
  return i >= 0 ? href.slice(i + 1) : null;
}

/** The sidebar item for a page. The clinic logo also links to /app, so skip aria-label-only links. */
function navLink(href: string) {
  const path = pathOnly(href);
  const links = [...document.querySelectorAll<HTMLElement>(`[data-clinic-nav] a[href="${path}"]`)];
  return links.find((link) => !link.hasAttribute("aria-label")) ?? links[0] ?? null;
}

function settingsTabButton(tab: string) {
  const nodes = [...document.querySelectorAll<HTMLElement>(`[data-tour="settings-${tab}"]`)];
  // Prefer the visible nav (desktop sidebar vs mobile chip strip).
  return (
    nodes.find((el) => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    }) ??
    nodes[0] ??
    null
  );
}

function highlightTarget(href: string | null) {
  if (!href) return null;
  const tab = hashOnly(href);
  if (tab && pathOnly(href).startsWith("/app/settings")) {
    return settingsTabButton(tab) ?? navLink(href);
  }
  return navLink(href);
}

export function startTour() {
  window.dispatchEvent(new Event(EVENT));
}

/** Setup just finished on its own page: the tour starts as soon as the desk has drawn. */
export function startTourWhenDeskOpens() {
  useOnboardingStore.getState().setStartTourOnOpen(true);
}

/**
 * Highlights each sidebar / settings item in turn. Shown once per person on first visit
 * (per device, tour v2), and on demand from the setup checklist.
 */
export function GuidedTour() {
  const session = useQuery(sessionQuery);
  const staffId = session.data?.id;
  const role = session.data?.role as "owner" | "receptionist" | "doctor" | undefined;
  const hydrated = useOnboardingHydrated();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [steps, setSteps] = useState<Step[]>([]);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const begin = useCallback(() => {
    // Wait until role is known so owner/doctor steps are not mixed.
    if (!role) return;
    const shown = STEPS.filter((step) => {
      if (step.roles && !step.roles.includes(role)) return false;
      if (!step.href) return true;
      // Settings hash steps: only owners; page must exist in sidebar.
      if (pathOnly(step.href).startsWith("/app/settings")) {
        return role === "owner" && Boolean(navLink("/app/settings"));
      }
      return Boolean(navLink(step.href));
    });
    setSteps(shown);
    setIndex(0);
    setOpen(true);
  }, [role]);

  useEffect(() => {
    const onStart = () => begin();
    window.addEventListener(EVENT, onStart);
    return () => window.removeEventListener(EVENT, onStart);
  }, [begin]);

  // First visit: start once the sidebar has drawn — never during plan/setup redirects.
  useEffect(() => {
    if (!staffId || !role || !hydrated || navigator.webdriver) return;
    if (session.data?.clinic?.needsPlanChoice || session.data?.clinic?.setupStep) return;
    const store = useOnboardingStore.getState();
    const fromSetup = store.startTourOnOpen;
    if (fromSetup) store.setStartTourOnOpen(false);
    if (!fromSetup && isTourDone(store, staffId)) return;
    const timer = window.setTimeout(begin, 1400);
    return () => window.clearTimeout(timer);
  }, [staffId, role, hydrated, begin, session.data?.clinic?.needsPlanChoice, session.data?.clinic?.setupStep]);

  const step = steps[index];
  const router = useRouter();
  const pathname = usePathname();

  // Open the page (and settings hash) so the person sees it behind the card.
  useEffect(() => {
    if (!open || !step?.href) return;
    const path = pathOnly(step.href);
    const hash = hashOnly(step.href);
    const wantHash = hash ? `#${hash}` : "";
    // Same path, new settings tab: Next may skip the navigation — set hash directly.
    if (pathname === path && hash) {
      if (window.location.hash !== wantHash) {
        window.location.hash = hash;
      }
      return;
    }
    const target = hash ? `${path}#${hash}` : path;
    const here = `${pathname}${window.location.hash || ""}`;
    if (here !== target) router.push(target);
  }, [open, step, pathname, router]);

  // Keep the highlight on the nav / settings tab.
  useEffect(() => {
    if (!open || !step) {
      setRect(null);
      return;
    }
    if (!step.href) {
      setRect(null);
      return;
    }
    let frame = 0;
    let tries = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = highlightTarget(step.href);
        const box = el?.getBoundingClientRect();
        if (box && box.width > 0 && box.height > 0) {
          setRect(box);
          return;
        }
        // Settings panel may still be mounting after hash navigation.
        if (tries < 20) {
          tries += 1;
          window.setTimeout(measure, 50);
        } else {
          setRect(null);
        }
      });
    };
    highlightTarget(step.href)?.scrollIntoView({ block: "nearest" });
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, step, pathname]);

  const finish = useCallback(() => {
    setOpen(false);
    if (staffId) useOnboardingStore.getState().markTourDone(staffId);
    router.push("/app");
  }, [staffId, router]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
      if (event.key === "ArrowRight") setIndex((value) => Math.min(value + 1, steps.length - 1));
      if (event.key === "ArrowLeft") setIndex((value) => Math.max(value - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, finish, steps.length]);

  if (!open || !step) return null;
  const last = index === steps.length - 1;
  const cardWidth = Math.min(360, window.innerWidth - 24);
  const cardStyle = rect
    ? rect.right + 16 + cardWidth <= window.innerWidth - 12
      ? { top: Math.min(Math.max(rect.top - 8, 12), window.innerHeight - 280), left: rect.right + 16 }
      : {
          top: Math.min(rect.bottom + 12, window.innerHeight - 280),
          left: Math.min(Math.max(rect.left, 12), window.innerWidth - cardWidth - 12),
        }
    : { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={`Tour: ${step.title}`}>
      {rect ? (
        <div
          className="pointer-events-none fixed rounded-xl ring-2 ring-primary transition-all duration-200"
          style={{
            top: rect.top - 4,
            left: rect.left - 4,
            width: rect.width + 8,
            height: rect.height + 8,
            boxShadow: "0 0 0 9999px rgb(15 23 42 / 0.55)",
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-[1px]" />
      )}
      <div
        className="fixed w-[min(360px,calc(100vw-24px))] rounded-2xl border border-border bg-card p-4 shadow-2xl transition-[top,left] duration-200"
        style={cardStyle}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
            Step {index + 1} of {steps.length}
          </p>
          <button
            type="button"
            onClick={finish}
            className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted"
            aria-label="Close the tour"
          >
            <X className="size-4" />
          </button>
        </div>
        <h2 className="mt-1 text-base font-bold tracking-tight">{step.title}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <button type="button" onClick={finish} className="text-xs font-medium text-muted-foreground hover:text-foreground">
            Skip tour
          </button>
          <div className="flex gap-2">
            {index > 0 ? (
              <button
                type="button"
                onClick={() => setIndex(index - 1)}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-muted"
              >
                <ArrowLeft className="size-3.5" />
                Back
              </button>
            ) : null}
            <Button type="button" onClick={() => (last ? finish() : setIndex(index + 1))} size="sm">
              {last ? "Finish" : "Next"}
              {last ? null : <ArrowRight className="size-3.5" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
