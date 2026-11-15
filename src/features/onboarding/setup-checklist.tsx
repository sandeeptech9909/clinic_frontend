"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { receptionistsQuery } from "@/api/staff/staff.api";
import { isLocationComplete } from "@/lib/india";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, ChevronDown, Compass, Rocket } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { startTour, tourDoneKey } from "./guided-tour";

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

const subscribeStorage = (onChange: () => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener("clinicturn:tour-done", onChange);
  window.addEventListener("clinicturn:setup-mark", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("clinicturn:tour-done", onChange);
    window.removeEventListener("clinicturn:setup-mark", onChange);
  };
};

function readFlag(key: string) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function mark(key: string) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Blocked storage only means the step shows as not done.
  }
  window.dispatchEvent(new Event("clinicturn:setup-mark"));
}

/**
 * The owner's first steps, in order. A clinic cannot take a booking without a doctor and their
 * hours, so those two come first and are required; the rest make the first week smooth.
 */
export function SetupChecklist() {
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const clinic = session.data?.clinic;
  const staffId = session.data?.id ?? "";
  const allowReception = clinic?.allowReceptionistLogins === true;
  const reception = useQuery({ ...receptionistsQuery, enabled: allowReception });
  const flags = useSyncExternalStore(
    subscribeStorage,
    () => [readFlag(tourDoneKey(staffId)), readFlag(`ct-setup-qr-${staffId}`), readFlag(`ct-setup-walkin-${staffId}`), readFlag(`ct-setup-hidden-${staffId}`)].join(","),
    () => "1,1,1,1",
  );
  const [tourDone, qrDone, walkinDone, hidden] = flags.split(",").map((value) => value === "true");
  const [open, setOpen] = useState(true);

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
      title: "Print the booking QR",
      detail: "Patients scan it at reception, book in a minute, and get their queue number on WhatsApp.",
      href: "/app/settings#booking",
      action: () => mark(`ct-setup-qr-${staffId}`),
      cta: "Open QR",
      done: qrDone,
      required: false,
    },
    {
      id: "walkin",
      title: "Try a test walk-in",
      detail: "Issue a token to your own number: you will see the WhatsApp message a patient gets.",
      href: "/app/queue",
      action: () => mark(`ct-setup-walkin-${staffId}`),
      cta: "Open queue",
      done: walkinDone,
      required: false,
    },
    {
      id: "tour",
      title: "Take the 1-minute tour",
      detail: "What every page in the sidebar is for.",
      action: startTour,
      cta: "Start tour",
      done: tourDone,
      required: false,
    },
  ];

  const doneCount = items.filter((item) => item.done).length;
  const requiredLeft = items.filter((item) => item.required && !item.done).length;
  const allDone = doneCount === items.length;

  useEffect(() => {
    // Collapse once the clinic can take bookings, so it stops crowding the dashboard.
    if (requiredLeft === 0) setOpen(false);
  }, [requiredLeft]);

  if (!session.data || session.data.role !== "owner" || doctors.isPending) return null;
  if (allDone || (hidden && requiredLeft === 0)) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-card" aria-label="Clinic setup">
      <button type="button" onClick={() => setOpen((value) => !value)} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Rocket className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold">{requiredLeft > 0 ? "Finish setting up your clinic" : "Your clinic is ready for bookings"}</span>
          <span className="block text-xs text-muted-foreground">
            {requiredLeft > 0
              ? `${requiredLeft} required step${requiredLeft === 1 ? "" : "s"} left before patients can book.`
              : `${doneCount} of ${items.length} done. The rest make your first week smoother.`}
          </span>
        </span>
        <span className="hidden w-28 sm:block">
          <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-primary transition-all" style={{ width: `${(doneCount / items.length) * 100}%` }} />
          </span>
          <span className="mt-1 block text-right text-[10px] font-medium text-muted-foreground tabular-nums">
            {doneCount}/{items.length}
          </span>
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open ? (
        <div className="border-t border-border">
          <ol>
            {items.map((item, index) => (
              <li key={item.id} className="flex items-center gap-3 border-b border-border/60 px-4 py-3 last:border-0">
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold",
                    item.done ? "bg-success text-white" : item.required ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                  )}
                >
                  {item.done ? <Check className="size-4" /> : index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("flex flex-wrap items-center gap-1.5 text-sm font-semibold", item.done && "text-muted-foreground line-through decoration-1")}>
                    {item.title}
                    {item.required && !item.done ? (
                      <span className="rounded-full bg-primary/10 px-1.5 py-px text-[10px] font-bold text-primary no-underline">Required</span>
                    ) : null}
                  </span>
                  {!item.done ? <span className="block text-xs text-muted-foreground">{item.detail}</span> : null}
                </span>
                {!item.done ? (
                  item.href ? (
                    <Link
                      href={item.href}
                      onClick={item.action}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground"
                    >
                      {item.cta}
                      <ArrowRight className="size-3.5" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={item.action}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-primary/40 px-3 text-xs font-semibold text-primary"
                    >
                      <Compass className="size-3.5" />
                      {item.cta}
                    </button>
                  )
                ) : null}
              </li>
            ))}
          </ol>
          {requiredLeft === 0 ? (
            <div className="flex justify-end px-4 py-2">
              <button type="button" onClick={() => mark(`ct-setup-hidden-${staffId}`)} className="text-xs font-medium text-muted-foreground hover:text-foreground">
                Hide this checklist
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
