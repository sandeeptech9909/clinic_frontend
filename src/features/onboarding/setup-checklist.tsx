"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { receptionistsQuery } from "@/api/staff/staff.api";
import { isLocationComplete } from "@/lib/india";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Compass, Rocket } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { isMarked, isTourDone, useOnboardingHydrated, useOnboardingStore } from "@/stores/onboarding-store";
import { startTour } from "./guided-tour";

type Item = {
  id: string;
  title: string;
  detail: string;
  href?: string;
  action?: () => void;
  cta: string;
  done: boolean;
  required: boolean;
};

/**
 * The owner's first steps, in order. A clinic cannot take a booking without a doctor and their
 * hours, so those two come first and are required; the rest make the first week smooth.
 */
/** The steps, how many are done, and whether the owner should still see them. */
function useSetupSteps() {
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const clinic = session.data?.clinic;
  const staffId = session.data?.id ?? "";
  const allowReception = clinic?.allowReceptionistLogins === true;
  // The login list is the owner's; the checklist shows only to the owner anyway.
  const reception = useQuery({ ...receptionistsQuery, enabled: allowReception && session.data?.role === "owner" });
  const hydrated = useOnboardingHydrated();
  const tourDone = useOnboardingStore((state) => isTourDone(state, staffId));
  const qrDone = useOnboardingStore((state) => isMarked(state, staffId, "qr"));
  const walkinDone = useOnboardingStore((state) => isMarked(state, staffId, "walkin"));
  const hidden = useOnboardingStore((state) => isMarked(state, staffId, "hidden"));
  const markStep = useOnboardingStore((state) => state.mark);
  const mark = (key: "qr" | "walkin" | "hidden") => markStep(staffId, key);

  const roster = (doctors.data ?? []).filter((doctor) => doctor.isActive);
  const items: Item[] = [
    {
      id: "clinic-hours",
      title: "Set clinic hours",
      detail: "Which days the clinic is open, and from when to when — like Google Business hours.",
      href: "/app/settings#hours",
      cta: "Set clinic hours",
      done: clinic?.clinicHoursConfigured === true,
      required: true,
    },
    {
      id: "doctor",
      title: "Add your first doctor",
      detail: "Name, speciality, fee, and their own login. Every booking is with a doctor.",
      href: "/app/doctors/new",
      cta: "Add doctor",
      done: roster.length > 0,
      required: true,
    },
    {
      id: "hours",
      title: "Set the doctor's weekly hours",
      detail: "Which days and times they see patients. Must stay inside clinic hours.",
      href: "/app/doctors",
      cta: "Set hours",
      done: roster.some((doctor) => doctor.schedules.length > 0),
      required: true,
    },
    {
      id: "address",
      title: "Add the clinic address",
      detail: "Shown on WhatsApp messages, the token slip, and prescriptions.",
      href: "/app/settings#clinic-address",
      cta: "Add address",
      done: isLocationComplete(clinic),
      required: false,
    },
    ...(allowReception
      ? [
          {
            id: "reception",
            title: "Give reception their login (optional)",
            detail: "The front desk runs the queue and bookings. No receptionist? The doctor can do it from the Doctor Desk.",
            href: "/app/team",
            cta: "Add receptionist",
            done: (reception.data?.staff.length ?? 0) > 0,
            required: false,
          },
        ]
      : []),
    {
      id: "qr",
      title: "Download the booking QR",
      detail: "Save the stand PNG or QR for reception. Patients scan, book in a minute, and get their queue number on WhatsApp.",
      href: "/app/settings#booking",
      action: () => mark("qr"),
      cta: "Open Booking QR",
      done: qrDone,
      required: false,
    },
    {
      id: "walkin",
      title: "Try a test walk-in",
      detail: "Issue a token to your own number: you will see the WhatsApp message a patient gets.",
      href: "/app/queue",
      action: () => mark("walkin"),
      cta: "Open queue",
      done: walkinDone,
      required: false,
    },
    {
      id: "tour",
      title: "Take the full desk tour",
      detail: "Every page in the sidebar, then every Settings tab — hours, holidays, WhatsApp, Booking QR, plan, and more.",
      action: startTour,
      cta: "Start full tour",
      done: tourDone,
      required: false,
    },
  ];

  const doneCount = items.filter((item) => item.done).length;
  const requiredLeft = items.filter((item) => item.required && !item.done).length;
  const allDone = doneCount === items.length;

  const visible = hydrated && Boolean(session.data) && session.data?.role === "owner" && !doctors.isPending && !allDone && !(hidden && requiredLeft === 0);
  return { items, doneCount, requiredLeft, visible, hide: () => mark("hidden") };
}


/**
 * Clinic setup as a small progress button in the header. It opens the steps in a popup, shows
 * a dot while a required step is left, and goes away once every step is done (or the owner hides
 * it after the clinic can take bookings).
 */
export function SetupProgressButton() {
  const { items, doneCount, requiredLeft, visible, hide } = useSetupSteps();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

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

  if (!visible) return null;
  const percent = Math.round((doneCount / items.length) * 100);
  const ring = 2 * Math.PI * 9;

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Clinic setup, ${doneCount} of ${items.length} done`}
        className={cn(
          "relative flex h-9 items-center gap-2 rounded-xl border px-2 text-[13px] font-semibold transition-colors sm:px-2.5",
          requiredLeft > 0 ? "border-warning/40 bg-warning/8 text-foreground hover:bg-warning/12" : "border-border/70 bg-background text-foreground hover:bg-muted",
        )}
      >
        <svg viewBox="0 0 24 24" className="size-6 -rotate-90" aria-hidden>
          <circle cx="12" cy="12" r="9" fill="none" strokeWidth="3" className="stroke-muted" />
          <circle cx="12" cy="12" r="9" fill="none" strokeWidth="3" strokeLinecap="round" className={requiredLeft > 0 ? "stroke-warning" : "stroke-primary"} strokeDasharray={ring} strokeDashoffset={ring - (ring * percent) / 100} />
        </svg>
        <span className="hidden lg:inline">{requiredLeft > 0 ? "Finish setup" : "Setup"}</span>
        <span className="hidden text-[12px] text-muted-foreground tabular-nums min-[420px]:inline">
          {doneCount}/{items.length}
        </span>
        {requiredLeft > 0 ? <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-warning ring-2 ring-card" /> : null}
      </button>

      {open ? (
        <div role="dialog" aria-label="Clinic setup" className="fixed inset-x-3 top-[4.25rem] z-50 overflow-hidden rounded-2xl border border-border/70 bg-popover shadow-pop sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-[400px]">
          <div className="flex items-center gap-3 border-b border-border/60 px-4 py-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Rocket className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{requiredLeft > 0 ? "Finish setting up your clinic" : "Your clinic is ready for bookings"}</p>
              <p className="text-xs text-muted-foreground">
                {requiredLeft > 0
                  ? `${requiredLeft} required step${requiredLeft === 1 ? "" : "s"} left before patients can book.`
                  : `${doneCount} of ${items.length} done. The rest make your first week smoother.`}
              </p>
            </div>
          </div>
          <div className="h-1 bg-muted">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
          </div>
          <ol className="max-h-[min(60vh,440px)] overflow-y-auto">
            {items.map((item, index) => (
              <li key={item.id} className="flex items-start gap-3 border-b border-border/50 px-4 py-3 last:border-0">
                <span
                  className={cn(
                    "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                    item.done ? "bg-success text-white" : item.required ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                  )}
                >
                  {item.done ? <Check className="size-3.5" /> : index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("flex flex-wrap items-center gap-1.5 text-[13px] font-semibold", item.done && "text-muted-foreground line-through decoration-1")}>
                    {item.title}
                    {item.required && !item.done ? <span className="rounded-full bg-primary/10 px-1.5 py-px text-[10px] font-bold text-primary">Required</span> : null}
                  </span>
                  {!item.done ? (
                    <>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{item.detail}</span>
                      {item.href ? (
                        <Link
                          href={item.href}
                          onClick={() => {
                            item.action?.();
                            setOpen(false);
                          }}
                          className="mt-2 inline-flex h-7 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-semibold text-primary-foreground"
                        >
                          {item.cta}
                          <ArrowRight className="size-3.5" />
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            item.action?.();
                            setOpen(false);
                          }}
                          className="mt-2 inline-flex h-7 items-center gap-1 rounded-lg border border-primary/40 px-2.5 text-xs font-semibold text-primary"
                        >
                          <Compass className="size-3.5" />
                          {item.cta}
                        </button>
                      )}
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
          {requiredLeft === 0 ? (
            <div className="flex justify-end border-t border-border/60 px-4 py-2.5">
              <button
                type="button"
                onClick={() => {
                  hide();
                  setOpen(false);
                }}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Hide this checklist
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
