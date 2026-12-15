"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import { doctorsQuery, updateDoctor, type Doctor } from "@/api/doctors/doctors.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Input, labelClass } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { Card } from "@/features/dashboard/clinic-overview";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Circle, Clock, Copy, ExternalLink, IndianRupee, MessageCircle, Stethoscope } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DutySwitch } from "./duty-switch";
import { WeeklyScheduleEditor } from "./weekly-schedule-editor";

const STEPS = [
  { key: "hours", label: "Hours", hint: "When patients can book", icon: Clock },
  { key: "fees", label: "Fees", hint: "What a visit costs", icon: IndianRupee },
  { key: "whatsapp", label: "WhatsApp", hint: "How patients book", icon: MessageCircle },
] as const;
type Step = (typeof STEPS)[number]["key"] | "done";

const VISIT_MINUTES = [5, 8, 10, 12, 15, 20, 30];

/** What a doctor still needs before patients can book them; empty when ready. */
export function setupGaps(doctor: Pick<Doctor, "schedules" | "consultationFee" | "isActive" | "onDuty">) {
  const gaps: string[] = [];
  if (doctor.schedules.length === 0) gaps.push("weekly hours");
  if (doctor.consultationFee == null) gaps.push("visit fee");
  if (!doctor.isActive || !doctor.onDuty) gaps.push("on duty");
  return gaps;
}

function payload(doctor: Doctor) {
  return {
    name: doctor.name,
    specialty: doctor.specialty ?? null,
    avgConsultMinutes: doctor.avgConsultMinutes,
    isActive: doctor.isActive,
    whatsappPhone: doctor.whatsappPhone ?? null,
    qualification: doctor.qualification ?? null,
    experienceYears: doctor.experienceYears ?? null,
    registrationNumber: doctor.registrationNumber ?? null,
    consultationFee: doctor.consultationFee ?? null,
    followUpFee: doctor.followUpFee ?? null,
    roomNumber: doctor.roomNumber ?? null,
    bio: doctor.bio ?? null,
  };
}

/**
 * Three short steps right after a doctor is added (or any time they are not ready): weekly hours,
 * visit fee and length, and the WhatsApp line patients book on. Ends on a ready-for-bookings check.
 */
export function DoctorSetupScreen({ doctorId }: { doctorId: string }) {
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const queryClient = useQueryClient();
  const router = useRouter();
  const clinic = session.data?.clinic;
  const doctor = (doctors.data ?? []).find((row) => row.id === doctorId);
  const [step, setStep] = useState<Step>("hours");
  const [fee, setFee] = useState<string | null>(null);
  const [followUp, setFollowUp] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const allowOwnNumber = clinic?.allowDedicatedWhatsApp === true;

  const save = useMutation({
    mutationFn: async (changes: Partial<ReturnType<typeof payload>>) => {
      if (!doctor) throw new Error("Doctor not found");
      return updateDoctor(doctor.id, { ...payload(doctor), ...changes });
    },
    onError: (reason) => toast.error(reason instanceof ApiError ? reason.message : "Could not save"),
  });

  if (doctors.isPending) {
    return (
      <Page>
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </Page>
    );
  }
  if (!doctor) {
    return (
      <Page>
        <Card className="text-center text-[13.5px] text-muted-foreground">
          This doctor was not found.{" "}
          <Link href="/app/doctors" className="font-semibold text-primary hover:underline">
            Back to doctors
          </Link>
        </Card>
      </Page>
    );
  }

  const feeValue = fee ?? (doctor.consultationFee != null ? String(doctor.consultationFee) : "");
  const followValue = followUp ?? (doctor.followUpFee != null ? String(doctor.followUpFee) : "");
  const minutesValue = minutes ?? doctor.avgConsultMinutes;
  const roomValue = room ?? doctor.roomNumber ?? "";
  const phoneValue = phone ?? doctor.whatsappPhone ?? "";
  const gaps = setupGaps(doctor);
  const index = step === "done" ? STEPS.length : STEPS.findIndex((row) => row.key === step);
  const done = {
    hours: doctor.schedules.length > 0,
    fees: doctor.consultationFee != null,
    whatsapp: step === "done" || index > 2,
  };
  const bookingLink = clinic?.bookingLink ?? null;
  const testNumber = (doctor.whatsappPhone || clinic?.phone || "").replace(/\D/g, "");

  async function refresh() {
    await invalidateDoctorRosterQueries(queryClient);
  }

  return (
    <Page>
      {/* Who, and where they are in the setup */}
      <Card className="flex flex-col gap-3 p-3">
        <div className="flex items-center gap-3">
          <Link href="/app/doctors" aria-label="Back to doctors" className="grid size-9 shrink-0 place-items-center rounded-xl ring-1 ring-border hover:bg-muted">
            <ArrowLeft className="size-4" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-medium text-muted-foreground">Quick setup · 3 steps</p>
            <h1 className="line-clamp-2 text-[18px] leading-snug font-semibold tracking-[-0.02em]">Get {doctor.name} ready for bookings</h1>
          </div>
          {gaps.length === 0 ? (
            <span className="hidden items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-[12px] font-semibold text-success sm:inline-flex">
              <CheckCircle2 className="size-3.5" />
              Ready
            </span>
          ) : null}
        </div>
        <ol className="grid grid-cols-3 gap-2">
          {STEPS.map((row, position) => {
            const current = row.key === step;
            const finished = done[row.key] && !current;
            return (
              <li key={row.key}>
                <button
                  type="button"
                  onClick={() => setStep(row.key)}
                  className={cn("flex w-full min-w-0 flex-col items-center gap-1 rounded-lg px-1 py-2 text-left sm:flex-row sm:gap-2 sm:px-2 ring-1 transition-colors", current ? "bg-primary/8 ring-primary/40" : "ring-border/70 hover:bg-muted/50")}
                >
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg text-[12.5px] font-semibold", finished ? "bg-success text-white" : current ? "bg-primary text-primary-foreground" : "bg-muted text-foreground/70")}>
                    {finished ? <Check className="size-4" /> : position + 1}
                  </span>
                  <span className="min-w-0 max-w-full">
                    <span className="block truncate text-[13px] font-semibold">{row.label}</span>
                    <span className="hidden truncate text-[11px] text-muted-foreground sm:block">{row.hint}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="h-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${(Math.min(index, STEPS.length) / STEPS.length) * 100}%` }} />
        </div>
      </Card>

      {step === "hours" ? (
        <Card className="flex flex-col gap-3 p-3">
          <div>
            <h2 className="text-[15.5px] font-semibold">Step 1 · Weekly hours</h2>
            <p className="text-[12.5px] text-muted-foreground">Pick the days and times {doctor.name} sees patients. Bookings open only inside these hours.</p>
          </div>
          <WeeklyScheduleEditor
            key={`${doctor.id}-${doctor.schedules.length}`}
            doctorId={doctor.id}
            schedules={doctor.schedules}
            clinicOpenTime={clinic?.clinicOpenTime || "09:00"}
            clinicCloseTime={clinic?.clinicCloseTime || "21:00"}
            clinicWeeklyHours={clinic?.clinicWeeklyHours}
            onSaved={async () => {
              await refresh();
              toast.success("Hours saved.");
              setStep("fees");
            }}
          />
          {doctor.schedules.length > 0 ? (
            <div className="flex justify-end border-t border-border/60 pt-3">
              <Button type="button" variant="outline" className="h-10 gap-1.5 rounded-xl" onClick={() => setStep("fees")}>
                Keep these hours
                <ArrowRight className="size-4" />
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {step === "fees" ? (
        <Card className="flex flex-col gap-5 p-4 sm:p-5">
          <div>
            <h2 className="text-[15.5px] font-semibold">Step 2 · Fees and visit length</h2>
            <p className="text-[12.5px] text-muted-foreground">The visit length sets booking times and the wait patients are told.</p>
          </div>
          <div>
            <p className="mb-2 text-[13px] font-medium text-foreground/80">Time for one visit</p>
            <div className="flex flex-wrap gap-2">
              {VISIT_MINUTES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={minutesValue === value}
                  onClick={() => setMinutes(value)}
                  className={cn("h-10 rounded-xl px-3.5 text-[13px] font-medium ring-1", minutesValue === value ? "bg-primary text-primary-foreground ring-primary" : "ring-border hover:bg-muted")}
                >
                  {value} min
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className={labelClass}>
              First visit fee (₹) *
              <Input inputMode="numeric" value={feeValue} onChange={(event) => setFee(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="500" />
            </label>
            <label className={labelClass}>
              Follow-up fee (₹)
              <Input inputMode="numeric" value={followValue} onChange={(event) => setFollowUp(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="300" />
            </label>
            <label className={labelClass}>
              Room or cabin
              <Input value={roomValue} maxLength={20} onChange={(event) => setRoom(event.target.value)} placeholder="2" />
            </label>
          </div>
          <p className="text-[12px] text-muted-foreground">Enter 0 for free visits. The fee shows on the bill and in reports.</p>
          <div className="flex justify-between gap-2 border-t border-border/60 pt-3">
            <Button type="button" variant="ghost" className="h-10 gap-1.5 rounded-xl" onClick={() => setStep("hours")}>
              <ArrowLeft className="size-4" />
              Back
            </Button>
            <Button
              type="button"
              className="h-10 gap-1.5 rounded-xl px-4 font-semibold"
              disabled={!feeValue}
              loading={save.isPending}
              onClick={() =>
                save.mutate(
                  { consultationFee: Number(feeValue), followUpFee: followValue ? Number(followValue) : null, avgConsultMinutes: minutesValue, roomNumber: roomValue.trim() || null },
                  {
                    onSuccess: async () => {
                      await refresh();
                      setStep("whatsapp");
                    },
                  },
                )
              }
            >
              Save and continue
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </Card>
      ) : null}

      {step === "whatsapp" ? (
        <Card className="flex flex-col gap-5 p-4 sm:p-5">
          <div>
            <h2 className="text-[15.5px] font-semibold">Step 3 · Booking on WhatsApp</h2>
            <p className="text-[12.5px] text-muted-foreground">Patients book {doctor.name} by sending a message. Share the link on your WhatsApp status, Google profile or a poster.</p>
          </div>
          {allowOwnNumber ? (
            <label className={labelClass}>
              Doctor&apos;s own WhatsApp number (optional)
              <Input inputMode="tel" value={phoneValue} onChange={(event) => setPhone(event.target.value)} placeholder="+91 98765 43210" />
              <span className="text-[11.5px] font-normal text-muted-foreground">Leave empty to use the clinic line {clinic?.phone ?? ""}.</span>
            </label>
          ) : (
            <p className="rounded-xl bg-muted/50 px-3 py-2.5 text-[12.5px] text-muted-foreground">Patients book on the clinic line {clinic?.phone ?? ""}. Pro gives each doctor an own number.</p>
          )}
          <div className="rounded-2xl bg-success/6 p-4 ring-1 ring-success/25">
            <p className="text-[12px] font-semibold text-success">Patients book by sending</p>
            <p className="mt-1 font-mono text-[13.5px] font-semibold">BOOK {clinic?.slug ?? "clinic"} {doctor.name}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {bookingLink ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 gap-1.5 rounded-lg text-[12.5px]"
                  onClick={() =>
                    navigator.clipboard.writeText(bookingLink).then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    })
                  }
                >
                  {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                  {copied ? "Copied" : "Copy booking link"}
                </Button>
              ) : null}
              {testNumber ? (
                <a
                  href={`https://wa.me/${testNumber}?text=${encodeURIComponent(`BOOK ${clinic?.slug ?? ""} ${doctor.name}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium text-success ring-1 ring-success/30 hover:bg-success/8"
                >
                  Try a booking
                  <ExternalLink className="size-3" />
                </a>
              ) : null}
            </div>
          </div>
          <div className="flex justify-between gap-2 border-t border-border/60 pt-3">
            <Button type="button" variant="ghost" className="h-10 gap-1.5 rounded-xl" onClick={() => setStep("fees")}>
              <ArrowLeft className="size-4" />
              Back
            </Button>
            <Button
              type="button"
              className="h-10 gap-1.5 rounded-xl px-4 font-semibold"
              loading={save.isPending}
              onClick={() => {
                const next = allowOwnNumber ? phoneValue.trim() || null : doctor.whatsappPhone ?? null;
                if (next === (doctor.whatsappPhone ?? null)) {
                  setStep("done");
                  return;
                }
                save.mutate(
                  { whatsappPhone: next },
                  {
                    onSuccess: async () => {
                      await refresh();
                      setStep("done");
                    },
                  },
                );
              }}
            >
              Finish
              <Check className="size-4" />
            </Button>
          </div>
        </Card>
      ) : null}

      {step === "done" ? (
        <Card className="flex flex-col items-center gap-4 p-6 text-center sm:p-8">
          <span className={cn("grid size-14 place-items-center rounded-2xl", gaps.length ? "bg-warning/12 text-warning" : "bg-success/12 text-success")}>
            {gaps.length ? <Stethoscope className="size-6" /> : <CheckCircle2 className="size-7" />}
          </span>
          <div>
            <h2 className="text-[18px] font-semibold">{gaps.length ? "Almost ready" : `${doctor.name} is ready for bookings`}</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">{gaps.length ? `Still needed: ${gaps.join(", ")}.` : "Patients can book on WhatsApp and the queue is open."}</p>
          </div>
          <ul className="w-full max-w-sm space-y-2 text-left text-[13px]">
            {[
              { ok: doctor.schedules.length > 0, text: `Weekly hours: ${doctor.schedules.length ? `${new Set(doctor.schedules.map((row) => row.weekday)).size} days` : "not set"}` },
              { ok: doctor.consultationFee != null, text: `Visit fee: ${doctor.consultationFee != null ? `₹${doctor.consultationFee}` : "not set"} · ${doctor.avgConsultMinutes} min a visit` },
              { ok: doctor.isActive && doctor.onDuty, text: doctor.isActive && doctor.onDuty ? "On duty: taking bookings" : "Off duty: switch on to take bookings" },
            ].map((row) => (
              <li key={row.text} className="flex items-center gap-2.5 rounded-xl bg-muted/40 px-3 py-2">
                {row.ok ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : <Circle className="size-4 shrink-0 text-warning" />}
                <span className="flex-1">{row.text}</span>
                {!row.ok && row.text.startsWith("Off duty") && doctor.isActive ? <DutySwitch doctorId={doctor.id} onDuty={doctor.onDuty} /> : null}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={() => router.push(`/app/doctors/${doctor.id}/edit`)}>
              Full profile
            </Button>
            <Button type="button" className="h-10 rounded-xl px-4 font-semibold" onClick={() => router.push("/app/doctors")}>
              Done
            </Button>
          </div>
        </Card>
      ) : null}
    </Page>
  );
}
