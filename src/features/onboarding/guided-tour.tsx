"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { isTourDone, useOnboardingHydrated, useOnboardingStore } from "@/stores/onboarding-store";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type Step = { href: string | null; title: string; body: string };

/** What each part of the desk is for, in the order a new clinic meets them. Pages a role cannot open are skipped. */
const STEPS: Step[] = [
  { href: null, title: "Welcome to ClinicTurn", body: "A one-minute tour of the desk. You can skip it, and start it again any time from the dashboard checklist." },
  { href: "/app", title: "Dashboard", body: "Today at a glance: who is waiting, who is with the doctor, and who is done. Start a walk-in from here." },
  { href: "/app/queue", title: "Queue", body: "The live line for each doctor. Add a walk-in, call the next patient, and move patients with a drag. Patients get their turn alert on WhatsApp." },
  { href: "/app/appointments", title: "Appointments", body: "Bookings for any day. Book, move to another day, or cancel. The patient gets every change on WhatsApp." },
  { href: "/app/doctor", title: "Doctor Desk", body: "The doctor's screen: call the next patient, record vitals, write the prescription, and take a pending fee." },
  { href: "/app/patients", title: "Patients", body: "Every patient on record, with their visits. Book a returning patient in two taps." },
  { href: "/app/messages", title: "Messages", body: "Every WhatsApp message, like the WhatsApp app: what was sent, what the patient replied. Answer them here within 24 hours." },
  { href: "/app/inbox", title: "Inbox", body: "Alerts that need a person: a patient running late, asking to talk, or unhappy with a visit." },
  { href: "/app/doctors", title: "Doctors", body: "Add doctors, set their weekly hours, switch them on or off duty, and reset a forgotten login." },
  { href: "/app/doctors/me", title: "My profile", body: "Your details and weekly hours. Use On duty in the sidebar: off duty, patients cannot book you on WhatsApp or the QR." },
  { href: "/app/team", title: "Reception", body: "Give the front desk their own login. They run the queue and bookings; they cannot change plans or settings." },
  { href: "/app/settings", title: "Settings", body: "Clinic profile and address, the booking QR to print, payments, WhatsApp, and your plan." },
];

const EVENT = "clinicturn:start-tour";

/** The sidebar item for a page. The clinic logo also links to /app, so skip links that only carry an aria-label. */
function navLink(href: string) {
  const links = [...document.querySelectorAll<HTMLElement>(`[data-clinic-nav] a[href="${href}"]`)];
  return links.find((link) => !link.hasAttribute("aria-label")) ?? links[0] ?? null;
}

export function startTour() {
  window.dispatchEvent(new Event(EVENT));
}

/** Setup just finished on its own page: the tour starts as soon as the desk has drawn. */
export function startTourWhenDeskOpens() {
  useOnboardingStore.getState().setStartTourOnOpen(true);
}

/**
 * Highlights each sidebar item in turn and says what it is for. Shown once per person on their first
 * visit (per device), and on demand from the setup checklist.
 */
export function GuidedTour() {
  const session = useQuery(sessionQuery);
  const staffId = session.data?.id;
  const hydrated = useOnboardingHydrated();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [steps, setSteps] = useState<Step[]>([]);
  const [rect, setRect] = useState<DOMRect | null>(null);

  const begin = useCallback(() => {
    // Only the pages this person can open, as the sidebar shows them.
    const shown = STEPS.filter((step) => !step.href || navLink(step.href));
    setSteps(shown);
    setIndex(0);
    setOpen(true);
  }, []);

  useEffect(() => {
    const onStart = () => begin();
    window.addEventListener(EVENT, onStart);
    return () => window.removeEventListener(EVENT, onStart);
  }, [begin]);

  // First visit: start once the sidebar has drawn.
  useEffect(() => {
    // Automated browsers (end-to-end tests) are not new staff; the overlay would only block them.
    if (!staffId || !hydrated || navigator.webdriver) return;
    const store = useOnboardingStore.getState();
    const fromSetup = store.startTourOnOpen;
    if (fromSetup) store.setStartTourOnOpen(false);
    if (!fromSetup && isTourDone(store, staffId)) return;
    const timer = window.setTimeout(begin, 1200);
    return () => window.clearTimeout(timer);
  }, [staffId, hydrated, begin]);

  const step = steps[index];
  const router = useRouter();
  const pathname = usePathname();

  // Open the page the step is about, so the person sees it behind the card.
  useEffect(() => {
    if (open && step?.href && pathname !== step.href) router.push(step.href);
  }, [open, step, pathname, router]);

  // Keep the highlight on the sidebar item: it may scroll into view, and the window may resize.
  useEffect(() => {
    if (!open || !step?.href) {
      setRect(null);
      return;
    }
    const href = step.href;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = navLink(href)?.getBoundingClientRect();
        // A closed phone menu has no visible link: the card sits in the middle instead.
        setRect(box && box.width > 0 && box.height > 0 ? box : null);
      });
    };
    navLink(href)?.scrollIntoView({ block: "nearest" });
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, step]);

  const finish = useCallback(() => {
    setOpen(false);
    if (staffId) useOnboardingStore.getState().markTourDone(staffId);
    // Back to the dashboard, where the setup checklist is.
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
  // Beside the item when there is room, otherwise under it; always inside the window.
  const cardWidth = Math.min(340, window.innerWidth - 24);
  const cardStyle = rect
    ? rect.right + 16 + cardWidth <= window.innerWidth - 12
      ? { top: Math.min(Math.max(rect.top - 8, 12), window.innerHeight - 240), left: rect.right + 16 }
      : { top: Math.min(rect.bottom + 12, window.innerHeight - 240), left: Math.min(Math.max(rect.left, 12), window.innerWidth - cardWidth - 12) }
    : { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={`Tour: ${step.title}`}>
      {rect ? (
        <div
          className="pointer-events-none fixed rounded-xl ring-2 ring-primary transition-all duration-200"
          style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8, boxShadow: "0 0 0 9999px rgb(15 23 42 / 0.55)" }}
        />
      ) : (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-[1px]" />
      )}
      <div className="fixed w-[min(340px,calc(100vw-24px))] rounded-2xl border border-border bg-card p-4 shadow-2xl transition-[top,left] duration-200" style={cardStyle}>
        <div className="flex items-start justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
            Step {index + 1} of {steps.length}
          </p>
          <button type="button" onClick={finish} className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted" aria-label="Close the tour">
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
            <button
              type="button"
              onClick={() => (last ? finish() : setIndex(index + 1))}
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground"
            >
              {last ? "Finish" : "Next"}
              {last ? null : <ArrowRight className="size-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
