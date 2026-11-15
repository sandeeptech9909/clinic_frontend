"use client";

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
  type ClinicDayHours,
} from "@/lib/clinic-hours";
import { emptyLocation, locationProblem, type ClinicLocationValue } from "@/lib/india";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Check, Copy, KeyRound, Loader2, Stethoscope } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { OnboardingFrame } from "./onboarding-frame";
import { startTourWhenDeskOpens } from "./guided-tour";

type Stage = "clinic" | "doctor" | "hours";

const STAGES: Array<{ id: Stage; label: string }> = [
  { id: "clinic", label: "Clinic address & hours" },
  { id: "doctor", label: "First doctor" },
  { id: "hours", label: "Doctor's hours" },
];

/**
 * First-run setup, before the desk opens: the clinic's address and weekly hours, then the first
 * doctor and their hours (pre-filled from the clinic's). Every booking needs all three, so the
 * desk, the tour, and the checklist only start once this is done.
 */
export function SetupWizard() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const [stage, setStage] = useState<Stage | null>(null);
  const [location, setLocation] = useState<ClinicLocationValue>(emptyLocation);
  const [hours, setHours] = useState<ClinicDayHours[]>([]);
  const [doctorName, setDoctorName] = useState("Dr. ");
  const [doctorEmail, setDoctorEmail] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [fee, setFee] = useState("");
  const [created, setCreated] = useState<{ id: string; email: string; password: string; emailed: boolean } | null>(null);
  const started = useRef(false);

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
    setStage(clinic.setupStep);
    setLocation({
      addressLine: clinic.addressLine ?? clinic.address ?? "",
      city: clinic.city ?? "",
      state: clinic.state ?? "",
      pincode: clinic.pincode ?? "",
    });
    setHours(normalizeClinicWeeklyHours(clinic.clinicWeeklyHours, clinic.clinicOpenTime ?? "09:00", clinic.clinicCloseTime ?? "21:00"));
    setSpecialty(clinic.specialty?.split(",")[0]?.trim() ?? "");
  }, [session.data, clinic, router]);

  const saveClinic = useMutation({
    mutationFn: () => {
      const problem = locationProblem(location) ?? clinicHoursProblem(hours);
      if (problem) throw new ApiError(problem, 400);
      const window = clinicHoursWindow(hours);
      return updateSettings({
        name: clinic!.name,
        address: clinic!.address ?? null,
        location,
        phone: clinic!.phone ?? null,
        turnAlertAhead: clinic!.turnAlertAhead,
        clinicOpenTime: window.openTime,
        clinicCloseTime: window.closeTime,
        clinicWeeklyHours: serializeClinicWeeklyHours(hours),
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      setStage("doctor");
    },
    onError: (reason) => toast.error(reason instanceof Error ? reason.message : "That did not save. Try again."),
  });

  const addDoctor = useMutation({
    mutationFn: () => {
      if (!doctorFirstName(doctorName)) throw new ApiError("Enter the doctor's first name.", 400);
      if (!/^\S+@\S+\.\S+$/.test(doctorEmail.trim())) throw new ApiError("Enter the doctor's email: their login goes there.", 400);
      const amount = fee.trim() ? Number(fee) : null;
      if (amount !== null && (!Number.isFinite(amount) || amount < 0)) throw new ApiError("Enter the fee in rupees, or leave it empty.", 400);
      return createDoctor({
        name: doctorName.trim(),
        email: doctorEmail.trim().toLowerCase(),
        specialty: specialty.trim() || null,
        consultationFee: amount,
        followUpFee: amount,
      });
    },
    onSuccess: async (result) => {
      setCreated({ id: result.id, email: result.loginEmail, password: result.temporaryPassword, emailed: result.passwordSent });
      await queryClient.invalidateQueries({ queryKey: doctorsQuery.queryKey });
      setStage("hours");
    },
    onError: (reason) => toast.error(reason instanceof Error ? reason.message : "The doctor was not added. Try again."),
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

  const current = STAGES.findIndex((item) => item.id === stage);

  return (
    <OnboardingFrame who={session.data.name}>
      <div className="mx-auto w-full max-w-3xl">
        <header className="mt-2 text-center">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Set up {clinic?.name}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Three things before your first patient</h1>
          <p className="mt-1 text-sm text-muted-foreground">Patients can book only inside your hours, and only with a doctor. Takes about two minutes.</p>
        </header>

        <ol className="mt-5 grid grid-cols-3 gap-2" aria-label="Setup steps">
          {STAGES.map((item, index) => (
            <li
              key={item.id}
              aria-current={index === current ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold",
                index === current ? "border-primary bg-primary/5 text-foreground" : index < current ? "border-success/30 bg-success/5 text-success" : "border-border text-muted-foreground",
              )}
            >
              <span className={cn("grid size-5 shrink-0 place-items-center rounded-full text-[10px]", index < current ? "bg-success text-white" : index === current ? "bg-primary text-primary-foreground" : "bg-muted")}>
                {index < current ? <Check className="size-3" /> : index + 1}
              </span>
              <span className="truncate">{item.label}</span>
            </li>
          ))}
        </ol>

        {stage === "clinic" ? (
          <section className="mt-5 flex flex-col gap-5 rounded-2xl border border-border bg-card p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Building2 className="size-5 text-primary" />
              <h2 className="text-base font-semibold">Where and when is the clinic open?</h2>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-foreground">Clinic address</p>
              <p className="mb-3 text-xs text-muted-foreground">Printed on the token slip and sent with every booking on WhatsApp.</p>
              <LocationFields value={location} onChange={setLocation} idPrefix="setup-location" />
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-foreground">Clinic hours</p>
              <p className="mb-3 text-xs text-muted-foreground">Doctors' hours stay inside these. Add an evening shift on any day.</p>
              <ClinicHoursEditor value={hours} onChange={setHours} />
            </div>
            <div className="flex justify-end">
              <Button type="button" className="h-11 px-6" loading={saveClinic.isPending} onClick={() => saveClinic.mutate()}>
                Save and add a doctor
              </Button>
            </div>
          </section>
        ) : null}

        {stage === "doctor" ? (
          <form
            className="mt-5 flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
            onSubmit={(event) => {
              event.preventDefault();
              addDoctor.mutate();
            }}
          >
            <div className="flex items-center gap-2">
              <Stethoscope className="size-5 text-primary" />
              <h2 className="text-base font-semibold">Add your first doctor</h2>
            </div>
            <p className="-mt-2 text-xs text-muted-foreground">
              The doctor gets their own login. If you are the doctor, add yourself with another email. Reception can be added later.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <DoctorNameFields value={doctorName} onChange={setDoctorName} />
              <label className="label">
                Doctor&apos;s email *
                <input className="field h-10" type="email" autoComplete="off" placeholder="doctor@example.com" value={doctorEmail} onChange={(event) => setDoctorEmail(event.target.value)} required />
              </label>
              <label className="label">
                Speciality
                <input className="field h-10" placeholder="General Physician" value={specialty} onChange={(event) => setSpecialty(event.target.value)} />
              </label>
              <label className="label">
                Consultation fee (₹)
                <input className="field h-10" type="number" min={0} inputMode="numeric" placeholder="500" value={fee} onChange={(event) => setFee(event.target.value)} />
              </label>
            </div>
            <div className="flex justify-end">
              <Button type="submit" className="h-11 px-6" loading={addDoctor.isPending}>
                Add doctor
              </Button>
            </div>
          </form>
        ) : null}

        {stage === "hours" && created ? (
          <section className="mt-5 flex flex-col gap-4">
            <LoginCard created={created} />
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
              <h2 className="text-base font-semibold">{doctorName.trim()}&apos;s hours</h2>
              <p className="mb-3 text-xs text-muted-foreground">Filled in from the clinic&apos;s hours. Turn off the days they do not come, then save.</p>
              <WeeklyScheduleEditor
                doctorId={created.id}
                schedules={startingSchedule}
                clinicWeeklyHours={hours}
                clinicOpenTime={clinicHoursWindow(hours).openTime}
                clinicCloseTime={clinicHoursWindow(hours).closeTime}
                onSaved={finish}
              />
            </div>
          </section>
        ) : null}
      </div>
    </OnboardingFrame>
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
          <span className="font-mono font-semibold">{created.email}</span>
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
        {created.emailed ? "Also sent to the doctor's email." : "Share it with the doctor."} After signing in they switch On duty, and patients can book them.
      </p>
    </div>
  );
}
