"use client";

import { Input, labelClass } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { createDoctor, doctorsQuery } from "@/api/doctors/doctors.api";
import { updateSettings } from "@/api/settings/settings.api";
import { LocationFields } from "@/components/forms/location-fields";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { DoctorNameFields, doctorFirstName } from "@/features/doctors/doctor-name-fields";
import { WeeklyScheduleEditor } from "@/features/doctors/weekly-schedule-editor";
import { ClinicHoursEditor } from "@/features/settings/clinic-hours-editor";
import {
  clinicHoursProblem,
  clinicHoursWindow,
  dayShifts,
  normalizeClinicWeeklyHours,
  serializeClinicWeeklyHours,
  summarizeClinicHours,
  type ClinicDayHours,
} from "@/lib/clinic-hours";
import { emptyLocation, isLocationComplete, locationProblem, type ClinicLocationValue } from "@/lib/india";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CalendarClock, Check, Clock, Copy, KeyRound, Loader2, MapPin, Stethoscope } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { OnboardingFrame } from "./onboarding-frame";
import { startTourWhenDeskOpens } from "./guided-tour";

type Stage = "address" | "hours" | "doctor" | "doctorHours";

const STAGES: Array<{ id: Stage; title: string; detail: string; icon: typeof MapPin }> = [
  { id: "address", title: "Clinic address", detail: "Where patients come", icon: MapPin },
  { id: "hours", title: "Clinic hours", detail: "When you are open", icon: Clock },
  { id: "doctor", title: "First doctor", detail: "Who patients see", icon: Stethoscope },
  { id: "doctorHours", title: "Doctor's hours", detail: "When they can be booked", icon: CalendarClock },
];

/**
 * First-run setup, before the desk opens: the clinic's address and weekly hours, then the first
 * doctor and their hours (pre-filled from the clinic's). Every booking needs all of them, so the
 * desk, the tour, and the checklist only start once this is done. Each step saves on Next, so a
 * clinic that stops half-way picks up where it left off.
 */
export function SetupWizard() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const [stage, setStage] = useState<Stage | null>(null);
  const [location, setLocation] = useState<ClinicLocationValue>(emptyLocation);
  const [mapsUrl, setMapsUrl] = useState("");
  const [hours, setHours] = useState<ClinicDayHours[]>([]);
  // The hours Google has for the clinic, used on the hours step until the owner saves their own.
  const [hoursFromGoogle, setHoursFromGoogle] = useState(false);
  const [doctorName, setDoctorName] = useState("Dr. ");
  // Most clinics that sign up are one doctor who is also the owner: one login does it all.
  const [selfDoctor, setSelfDoctor] = useState(true);
  const [doctorEmail, setDoctorEmail] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [fee, setFee] = useState("");
  const [created, setCreated] = useState<{ id: string; email: string; password: string | null; emailed: boolean } | null>(null);
  const [saveSlot, setSaveSlot] = useState<HTMLDivElement | null>(null);
  const started = useRef(false);

  // An error from the last step should not hang over the next one.
  useEffect(() => {
    toast.dismiss();
  }, [stage]);

  // Start where the clinic left off, once. Later session refreshes must not jump the steps.
  useEffect(() => {
    if (!session.data || started.current) return;
    if (session.data.role !== "owner" || !clinic) {
      router.replace("/app");
      return;
    }
    if (clinic.needsPlanChoice) {
      router.replace("/onboarding/plan");
      return;
    }
    if (!clinic.setupStep) {
      router.replace("/app");
      return;
    }
    started.current = true;
    const saved = {
      addressLine: clinic.addressLine ?? clinic.address ?? "",
      city: clinic.city ?? "",
      state: clinic.state ?? "",
      pincode: clinic.pincode ?? "",
    };
    setLocation(saved);
    setMapsUrl(clinic.googleMapsUrl ?? "");
    setHours(normalizeClinicWeeklyHours(clinic.clinicWeeklyHours, clinic.clinicOpenTime ?? "09:00", clinic.clinicCloseTime ?? "21:00"));
    setSpecialty(clinic.specialty?.split(",")[0]?.trim() ?? "");
    // The owner as the doctor, until they say someone else sees the patients.
    if (session.data.name) setDoctorName(`Dr. ${session.data.name.replace(/^dr\.?\s*/i, "").trim()}`);
    setStage(clinic.setupStep === "doctor" ? "doctor" : isLocationComplete(saved) ? "hours" : "address");
  }, [session.data, clinic, router]);

  const base = () => ({
    name: clinic!.name,
    address: clinic!.address ?? null,
    phone: clinic!.phone ?? null,
    turnAlertAhead: clinic!.turnAlertAhead,
  });

  const saveAddress = useMutation({
    mutationFn: () => {
      const problem = locationProblem(location);
      if (problem) throw new ApiError(problem, 400);
      return updateSettings({ ...base(), location, ...(mapsUrl ? { googleMapsUrl: mapsUrl } : {}) });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      setStage("hours");
    },
    onError: (reason) => toast.error(reason),
  });

  const saveHours = useMutation({
    mutationFn: () => {
      const problem = clinicHoursProblem(hours);
      if (problem) throw new ApiError(problem, 400);
      const window = clinicHoursWindow(hours);
      return updateSettings({
        ...base(),
        clinicOpenTime: window.openTime,
        clinicCloseTime: window.closeTime,
        clinicWeeklyHours: serializeClinicWeeklyHours(hours),
      });
    },
    onSuccess: async () => {
      // A lab has no doctors: its collection counters are made from these hours, and the desk opens.
      if (clinic?.kind === "lab") return finish();
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      setStage("doctor");
    },
    onError: (reason) => toast.error(reason),
  });

  const addDoctor = useMutation({
    mutationFn: () => {
      if (!doctorFirstName(doctorName)) throw new ApiError("Enter the doctor's first name.", 400);
      if (!selfDoctor && !/^\S+@\S+\.\S+$/.test(doctorEmail.trim())) throw new ApiError("Enter the doctor's email: their login goes there.", 400);
      const amount = fee.trim() ? Number(fee) : null;
      if (amount !== null && (!Number.isFinite(amount) || amount < 0)) throw new ApiError("Enter the fee in rupees, or leave it empty.", 400);
      return createDoctor({
        name: doctorName.trim(),
        ...(selfDoctor ? { self: true } : { email: doctorEmail.trim().toLowerCase() }),
        specialty: specialty.trim() || null,
        consultationFee: amount,
        followUpFee: amount,
      });
    },
    onSuccess: async (result) => {
      setCreated({ id: result.id, email: result.loginEmail, password: result.temporaryPassword, emailed: result.passwordSent });
      await queryClient.invalidateQueries({ queryKey: doctorsQuery.queryKey });
      // The owner's own login now opens this doctor's screen.
      if (selfDoctor) await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      setStage("doctorHours");
    },
    onError: (reason) => toast.error(reason),
  });

  // The doctor's first week follows the clinic's hours; the owner trims it if they see fewer days.
  const startingSchedule = useMemo(
    () =>
      hours.flatMap((day) =>
        day.closed ? [] : dayShifts(day).map((shift) => ({ weekday: day.weekday, startTime: shift.openTime, endTime: shift.closeTime, maxTokens: 40 })),
      ),
    [hours],
  );

  async function finish() {
    await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
    startTourWhenDeskOpens();
    router.replace("/app");
  }

  if (!session.data || !stage) {
    return (
      <OnboardingFrame>
        <div className="grid flex-1 place-items-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading" />
        </div>
      </OnboardingFrame>
    );
  }

  const isLab = clinic?.kind === "lab";
  const stages = isLab ? LAB_STAGES : STAGES;
  const headings = isLab ? LAB_HEADINGS : HEADINGS;
  const current = stages.findIndex((item) => item.id === stage);
  const step = stages[current]!;
  const window = clinicHoursWindow(hours);

  // The step's primary action, in the bar that is always on screen.
  const action =
    stage === "address"
      ? { label: "Save and continue", run: () => saveAddress.mutate(), busy: saveAddress.isPending }
      : stage === "hours"
        ? { label: "Save hours", run: () => saveHours.mutate(), busy: saveHours.isPending }
        : stage === "doctor"
          ? { label: "Add doctor", run: () => addDoctor.mutate(), busy: addDoctor.isPending }
          : null;
  const back = stage === "hours" ? () => setStage("address") : stage === "doctor" ? () => setStage("hours") : null;

  return (
    <OnboardingFrame who={session.data.name}>
      <div className="mx-auto grid w-full max-w-5xl flex-1 gap-6 pt-2 pb-28 lg:grid-cols-[240px_minmax(0,1fr)] lg:pb-10">
        {/* Steps: a rail on wide screens, a progress line on phones. */}
        <aside className="hidden lg:block">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">Set up</p>
          <h1 className="mt-1 text-xl font-bold leading-tight tracking-tight">{clinic?.name}</h1>
          <p className="mt-1 text-xs text-muted-foreground">{clinic?.kind === "lab" ? "Two short steps, then add your tests." : "Four short steps. Patients can book once a doctor has hours."}</p>
          <ol className="mt-6 flex flex-col gap-1">
            {stages.map((item, index) => {
              const done = index < current;
              const here = index === current;
              const Icon = item.icon;
              return (
                <li
                  key={item.id}
                  aria-current={here ? "step" : undefined}
                  className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5", here && "bg-card shadow-sm ring-1 ring-border")}
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full",
                      done ? "bg-success text-white" : here ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {done ? <Check className="size-4" /> : <Icon className="size-4" />}
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block text-sm font-semibold", here ? "text-foreground" : "text-muted-foreground")}>{item.title}</span>
                    <span className="block text-[11px] text-muted-foreground">{item.detail}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </aside>

        <div className="min-w-0">
          <div className="mb-4 lg:hidden">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-primary">
                Step {current + 1} of {stages.length}
              </span>
              <span className="text-muted-foreground">{clinic?.name}</span>
            </div>
            <div className="mt-2 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }} aria-hidden>
              {stages.map((item, index) => (
                <span key={item.id} className={cn("h-1.5 rounded-full", index <= current ? "bg-primary" : "bg-muted")} />
              ))}
            </div>
          </div>

          {clinic?.requiresAdminApproval ? (
            <p className="mb-3 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-foreground">
              Fill these in now. Your desk opens once ClinicTurn admin approves the account
              {clinic.approvalContact?.name ? (
                <>
                  {" "}— call <b>{clinic.approvalContact.name}</b>
                  {clinic.approvalContact.phoneDisplay ? <> on {clinic.approvalContact.phoneDisplay}</> : null} to get it done sooner
                </>
              ) : null}
              .
            </p>
          ) : null}
          <section className="rounded-2xl border border-border bg-card shadow-sm">
            <header className="flex items-start gap-3 border-b border-border/70 px-5 py-4 sm:px-6">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <step.icon className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-bold tracking-tight">{headings[stage].title}</h2>
                <p className="text-sm text-muted-foreground">{headings[stage].detail}</p>
              </div>
            </header>

            <div className="px-5 py-5 sm:px-6">
              {stage === "address" ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    saveAddress.mutate();
                  }}
                >
                  <LocationFields
                    value={location}
                    onChange={setLocation}
                    onMapsUrl={setMapsUrl}
                    onPlace={(place) => {
                      if (place.weeklyHours && !clinic?.clinicHoursConfigured) {
                        setHours(normalizeClinicWeeklyHours(place.weeklyHours));
                        setHoursFromGoogle(true);
                      }
                    }}
                    idPrefix="setup-location"
                  />
                  {mapsUrl ? (
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-success">
                      <Check className="size-3.5" /> Google Maps link added: patients get directions with every booking.
                    </p>
                  ) : null}
                  <button type="submit" className="sr-only" tabIndex={-1} aria-hidden>
                    Save
                  </button>
                </form>
              ) : null}

              {stage === "hours" ? (
                <div className="flex flex-col gap-3">
                  {hoursFromGoogle ? (
                    <p className="flex items-center gap-1.5 rounded-xl bg-success/8 px-3 py-2 text-xs font-medium text-success">
                      <Check className="size-3.5 shrink-0" /> Filled from your Google listing. Change any day that is wrong.
                    </p>
                  ) : null}
                  <ClinicHoursEditor value={hours} onChange={setHours} />
                </div>
              ) : null}

              {stage === "doctor" ? (
                <form
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    addDoctor.mutate();
                  }}
                >
                  <fieldset className="sm:col-span-2">
                    <legend className="mb-2 text-sm font-semibold">Who sees the patients?</legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup">
                      <WhoChoice
                        checked={selfDoctor}
                        onSelect={() => setSelfDoctor(true)}
                        title="I do"
                        detail="One login for everything: patients, prescriptions, fees and settings."
                      />
                      <WhoChoice
                        checked={!selfDoctor}
                        onSelect={() => setSelfDoctor(false)}
                        title="Another doctor"
                        detail="They get their own login by email."
                      />
                    </div>
                  </fieldset>
                  <DoctorNameFields value={doctorName} onChange={setDoctorName} />
                  {selfDoctor ? null : (
                    <label className={labelClass}>
                      Doctor&apos;s email *
                      <Input  type="email" autoComplete="off" placeholder="doctor@example.com" value={doctorEmail} onChange={(event) => setDoctorEmail(event.target.value)} required />
                      <span className="text-[11px] font-normal text-muted-foreground">Their login is sent here. It cannot be the email you sign in with.</span>
                    </label>
                  )}
                  <label className={labelClass}>
                    Speciality
                    <Input  placeholder="General Physician" value={specialty} onChange={(event) => setSpecialty(event.target.value)} />
                  </label>
                  <label className={labelClass}>
                    Consultation fee (₹)
                    <Input  type="number" min={0} inputMode="numeric" placeholder="500" value={fee} onChange={(event) => setFee(event.target.value)} />
                    <span className="text-[11px] font-normal text-muted-foreground">Shown at the desk when a walk-in pays. Change it any time.</span>
                  </label>
                  <button type="submit" className="sr-only" tabIndex={-1} aria-hidden>
                    Add doctor
                  </button>
                </form>
              ) : null}

              {stage === "doctorHours" && created ? (
                <div className="flex flex-col gap-4">
                  {created.password ? (
                    <LoginCard created={{ ...created, password: created.password }} />
                  ) : (
                    <p className="flex items-center gap-2 rounded-2xl border border-success/30 bg-success/5 p-4 text-sm font-semibold">
                      <Check className="size-4 text-success" /> You are on the roster. Your own login opens your patients, prescriptions and fees.
                    </p>
                  )}
                  <WeeklyScheduleEditor
                    doctorId={created.id}
                    schedules={startingSchedule}
                    clinicWeeklyHours={hours}
                    clinicOpenTime={window.openTime}
                    clinicCloseTime={window.closeTime}
                    onSaved={finish}
                    actionsTarget={saveSlot}
                  />
                </div>
              ) : null}
            </div>
          </section>
        </div>
      </div>

      {/* Always on screen, however long the step is. */}
      <ActionBar>
        <div className="min-w-0">
          {back ? (
            <Button type="button" variant="ghost" onClick={back}>
              <ArrowLeft className="size-4" />
              Back
            </Button>
          ) : stage === "doctorHours" ? (
            <button type="button" className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" onClick={() => void finish()}>
              Set hours later
            </button>
          ) : null}
        </div>
        <div className="flex min-w-0 items-center gap-3">
          {stage === "hours" ? <span className="hidden truncate text-xs text-muted-foreground sm:inline">{summarizeClinicHours(hours)}</span> : null}
          {action ? (
            <Button type="button" size="lg" loading={action.busy} onClick={action.run} className="min-w-[10rem]">
              {action.label}
              <ArrowRight className="size-4" />
            </Button>
          ) : (
            <div ref={setSaveSlot} className="contents" />
          )}
        </div>
      </ActionBar>
    </OnboardingFrame>
  );
}

const HEADINGS: Record<Stage, { title: string; detail: string }> = {
  address: { title: "Where is the clinic?", detail: "Search it on Google, or type it in. It goes on the token slip and every WhatsApp booking." },
  hours: { title: "When is the clinic open?", detail: "Tap a day to change it. Doctors' hours stay inside these, and patients book only inside them." },
  doctor: { title: "Add your first doctor", detail: "If you see the patients yourself, choose \"I do\": no second login. You can add more doctors and reception later." },
  doctorHours: { title: "When does the doctor see patients?", detail: "Filled in from the clinic's hours. Turn off the days they do not come, then save." },
};

/** A lab has collection counters instead of doctors, so it stops after its hours. */
const LAB_STAGES = [
  { ...STAGES[0], title: "Pathology Lab address", detail: "Where patients come" },
  { ...STAGES[1], title: "Pathology Lab hours", detail: "When samples are taken" },
];

const LAB_HEADINGS: Record<Stage, { title: string; detail: string }> = {
  ...HEADINGS,
  address: { title: "Where is the lab?", detail: "Search it on Google, or type it in. It goes on every WhatsApp booking and the home-collection map." },
  hours: {
    title: "When is the lab open?",
    detail: "Tap a day to change it. Lab visits are booked in 15-minute slots and home collections in 1-hour windows inside these hours.",
  },
};

function ActionBar({ children }: { children: ReactNode }) {
  return (
    // Bleeds past the page's side and bottom padding so it spans the screen and sits on its edge.
    <div className="sticky bottom-0 z-20 -mx-4 mt-auto -mb-12 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 sm:-mx-8">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-8 lg:pl-[calc(240px+1.5rem+2rem)]">{children}</div>
    </div>
  );
}

function WhoChoice({ checked, onSelect, title, detail }: { checked: boolean; onSelect: () => void; title: string; detail: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(
        "flex items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
        checked ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:bg-muted/50",
      )}
    >
      <span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border", checked ? "border-primary bg-primary" : "border-muted-foreground/40")}>
        {checked ? <span className="size-1.5 rounded-full bg-primary-foreground" /> : null}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
    </button>
  );
}

function LoginCard({ created }: { created: { email: string; password: string; emailed: boolean } }) {
  return (
    <div className="rounded-2xl border border-success/30 bg-success/5 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <KeyRound className="size-4 text-success" /> Doctor added. Their login:
      </p>
      <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
        <p className="rounded-lg bg-card px-3 py-2">
          <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Email</span>
          <span className="font-mono font-semibold break-all">{created.email}</span>
        </p>
        <p className="flex items-center justify-between gap-2 rounded-lg bg-card px-3 py-2">
          <span>
            <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Temporary password</span>
            <span className="font-mono font-semibold">{created.password}</span>
          </span>
          <button
            type="button"
            className="grid size-8 place-items-center rounded-md hover:bg-muted"
            aria-label="Copy password"
            onClick={() => {
              void navigator.clipboard?.writeText(created.password);
              toast.success("Password copied");
            }}
          >
            <Copy className="size-3.5" />
          </button>
        </p>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        {created.emailed ? "Also sent to the doctor's email." : "Share it with the doctor."} They are on duty already, so patients can book them inside their hours.
      </p>
    </div>
  );
}
