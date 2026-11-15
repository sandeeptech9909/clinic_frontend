"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { useSelectedDoctor } from "@/api/desk/desk";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { useClinicToday } from "@/lib/clinic-clock";
import { callNext, sendDelay } from "@/api/doctor/doctor.api";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { queueQuery } from "@/api/queue/queue.api";
import { ErrorText, Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  MessageCircle,
  Play,
  Timer,
  Users,
  Volume2,
  Activity,
  Printer,
  AlertTriangle,
  Pill,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { VitalsModal } from "@/components/queue/vitals-modal";
import { PrescriptionModal } from "@/components/queue/prescription-modal";
import { ThermalReceiptModal } from "@/components/queue/thermal-receipt-modal";
import { DutySwitch } from "@/features/doctors/duty-switch";
import { PendingPayment } from "./pending-payment";

export function DoctorScreen() {
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const clinic = session.data?.clinic;
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat = clinic?.dateFormat || "DD/MM/YYYY";
  const currencySymbol = "₹";
  const allowDigitalRx = clinic?.allowDigitalRx !== false;
  const locked = session.data?.role === "doctor" ? session.data.doctorId : null;
  const { doctorId, setDoctorId } = useSelectedDoctor(locked, doctors.data?.[0]?.id ?? "", timezone);
  const today = useClinicToday(timezone);
  const activeDoctors = (doctors.data ?? []).filter((d) => d.isActive || d.id === doctorId);
  const queue = useQuery(queueQuery(doctorId, today));
  const queryClient = useQueryClient();
  const [minutes, setMinutes] = useState(15);
  const [delayOpen, setDelayOpen] = useState(false);
  const [error, setError] = useState("");

  const [vitalsOpen, setVitalsOpen] = useState(false);
  const [prescriptionOpen, setPrescriptionOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);

  // Live stopwatch timer for current consultation
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Scratchpad clinical notes
  const [doctorNotes, setDoctorNotes] = useState("");
  const [notesCopied, setNotesCopied] = useState(false);

  // Calling toast notification
  const [callingNotice, setCallingNotice] = useState<string | null>(null);

  const serving = queue.data?.nowServing ?? null;
  const servingId = serving?.id;

  // Live timer effect
  useEffect(() => {
    if (!servingId) {
      setElapsedSeconds(0);
      return;
    }
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [servingId]);

  const next = useMutation({
    mutationFn: () => callNext(doctorId),
    onSuccess: async () => {
      setError("");
      setDoctorNotes(""); // clear scratchpad for next patient
      setCallingNotice("Calling next patient into consultation room...");
      setTimeout(() => setCallingNotice(null), 4000);
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not move the queue"),
  });

  const delay = useMutation({
    mutationFn: () => sendDelay(doctorId, minutes),
    onSuccess: async () => {
      setError("");
      await queryClient.invalidateQueries();
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not send the delay"),
  });

  const clearDelay = useMutation({
    mutationFn: () => sendDelay(doctorId, 0),
    onSuccess: async () => {
      setError("");
      await queryClient.invalidateQueries();
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not clear the delay"),
  });

  const waitingList = queue.data?.waiting ?? [];
  const upcoming = waitingList;
  const nextPatient = upcoming[0] ?? null;
  const currentDoctor = doctors.data?.find((doctor) => doctor.id === doctorId);
  const doctorName = currentDoctor?.name ?? "Doctor";
  const totalWaiting = waitingList.length;
  const doneToday = queue.data?.done.length ?? 0;
  const avgMinutes = currentDoctor?.avgConsultMinutes ?? 10;
  const onDuty = currentDoctor?.onDuty !== false;
  const canEditProfile =
    session.data?.role === "owner" ||
    (session.data?.role === "doctor" && session.data.doctorId === doctorId);

  const elapsedMins = Math.floor(elapsedSeconds / 60);
  const elapsedSecs = elapsedSeconds % 60;
  const formattedTimer = `${String(elapsedMins).padStart(2, "0")}:${String(elapsedSecs).padStart(2, "0")}`;
  const isOvertime = elapsedMins >= avgMinutes;

  return (
    <Page>
      <PageHeader
        title={locked || activeDoctors.length <= 1 ? doctorName : "Doctor desk"}
        detail={`${doctorName}${currentDoctor?.specialty ? ` · ${currentDoctor.specialty}` : ""}`}
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {/* A doctor switches duty in the sidebar; the owner does it here for any doctor. */}
            {session.data?.role === "owner" && currentDoctor ? <DutySwitch doctorId={currentDoctor.id} onDuty={currentDoctor.onDuty} /> : null}
            {canEditProfile && currentDoctor ? (
              <Link
                href={`/app/doctors/${currentDoctor.id}/edit`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted"
              >
                <Pencil className="size-3.5" />
                Edit
              </Link>
            ) : null}
            {locked || activeDoctors.length <= 1 ? null : (
              <select
                className="h-9 max-w-[16rem] rounded-lg border border-border bg-background px-3 text-sm outline-none"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                aria-label="Select doctor"
              >
                {activeDoctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                    {d.isActive ? "" : " (off duty)"}
                  </option>
                ))}
              </select>
            )}
          </div>
        }
      />

      {/* Calling Notification Pill */}
      {callingNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/8 px-3 py-2 text-xs font-medium text-primary">
          <Volume2 className="size-4" />
          <span>{callingNotice}</span>
        </div>
      )}

      {currentDoctor && !onDuty ? (
        <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs font-medium text-warning">
          {session.data?.role === "owner" ? "This doctor is off duty" : "You are off duty"}: patients cannot book on WhatsApp or the QR page.{" "}
          {session.data?.role === "owner" ? "Switch them on duty above." : <>Use <span className="font-bold">On duty</span> in the sidebar.</>} Visits already booked stay.
        </div>
      ) : null}

      {error ? <ErrorText>{error}</ErrorText> : null}

      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)]">
        {/* Active Consultation Spotlight */}
        <Panel className="relative flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-border pb-3">
              <span className="text-sm font-semibold">Now in room</span>

              {serving ? (
                <div className="flex items-center gap-3">
                  {/* Live Stopwatch Badge */}
                  <div
                    className={cn(
                      "flex items-center gap-1.5 rounded-xl border px-3 py-1 font-mono text-xs font-bold shadow-2xs transition-colors",
                      isOvertime
                        ? "border-warning/40 bg-warning/15 text-warning"
                        : "border-primary/30 bg-primary/10 text-primary"
                    )}
                  >
                    <Timer className="size-3.5 animate-spin" style={{ animationDuration: "8s" }} />
                    <span className="tabular-nums">{formattedTimer}</span>
                    <span className="text-[10px] font-normal opacity-80">
                      {isOvertime ? "(Over Avg)" : "elapsed"}
                    </span>
                  </div>

                </div>
              ) : null}
            </div>

            {queue.isPending ? (
              <div className="mt-6 space-y-3">
                <Skeleton className="h-12 w-28 rounded-2xl" />
                <Skeleton className="h-7 w-48" />
                <div className="flex flex-wrap gap-2">
                  <Skeleton className="h-7 w-20 rounded-xl" />
                  <Skeleton className="h-7 w-24 rounded-xl" />
                  <Skeleton className="h-7 w-28 rounded-xl" />
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <Skeleton className="h-28 rounded-2xl" />
                  <Skeleton className="h-28 rounded-2xl" />
                </div>
              </div>
            ) : serving ? (
              <div className="mt-6">
                <div className="flex items-baseline gap-4">
                  <p className="text-4xl font-semibold leading-none tracking-tight text-primary tabular-nums sm:text-5xl">
                    #{serving.tokenNo}
                  </p>
                </div>

                <h3 className="mt-3 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                  {serving.patientName}
                </h3>

                {serving.priority === "emergency" && (
                  <div className="mt-3 flex items-center gap-2 p-3 rounded-xl bg-destructive/15 border border-destructive/30 text-destructive font-bold text-xs">
                    <AlertTriangle className="size-4 text-destructive animate-bounce shrink-0" />
                    <span>⚡ EMERGENCY CASE · Attending patient with top priority bump</span>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                  {serving.gender ? (
                    <span className="rounded-xl border border-border/80 bg-muted/60 px-3 py-1 text-xs font-semibold capitalize text-foreground">
                      {serving.gender}
                    </span>
                  ) : null}
                  <span className="rounded-xl border border-border/80 bg-muted/60 px-3 py-1 text-xs font-semibold text-foreground">
                    {serving.age ? `Age ${serving.age}` : "Age not specified"}
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <Clock className="size-3.5 text-primary" />
                    Waited {serving.waitLabel} in lobby
                  </span>
                  <span>•</span>
                  <span className="flex items-center gap-1.5 text-xs font-medium text-success">
                    <MessageCircle className="size-3.5" />
                    WhatsApp Connected
                  </span>
                </div>

                {serving.paymentStatus === "pending" ? (
                  <PendingPayment key={serving.id} appointmentId={serving.id} fee={serving.consultationFee} currencySymbol={currencySymbol} />
                ) : null}

                {/* Vitals Triage & Rx Bar */}
                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
                  {/* Vitals Box */}
                  <div className="rounded-2xl border border-border/80 bg-card p-3.5 shadow-2xs">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                        <Activity className="size-3.5 text-destructive" />
                        <span>Patient Vitals</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setVitalsOpen(true)}
                        className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                      >
                        {serving.vitals ? "Edit Vitals" : "+ Record Vitals"}
                      </button>
                    </div>

                    {serving.vitals && Object.values(serving.vitals).some((v) => v !== null && v !== undefined) ? (
                      <div className="grid grid-cols-3 gap-2 text-xs">
                        {serving.vitals.bpSystolic && (
                          <div className="p-2 rounded-xl bg-destructive/10 border border-destructive/20">
                            <span className="text-[10px] text-muted-foreground block">BP</span>
                            <span className="font-bold text-foreground">
                              {serving.vitals.bpSystolic}/{serving.vitals.bpDiastolic || "-"}
                            </span>
                            <span className="text-[9px] text-muted-foreground ml-0.5">mmHg</span>
                          </div>
                        )}
                        {serving.vitals.pulse && (
                          <div className="p-2 rounded-xl bg-destructive/10 border border-destructive/20">
                            <span className="text-[10px] text-muted-foreground block">Pulse</span>
                            <span className="font-bold text-foreground">{serving.vitals.pulse}</span>
                            <span className="text-[9px] text-muted-foreground ml-0.5">bpm</span>
                          </div>
                        )}
                        {serving.vitals.spo2 && (
                          <div className="p-2 rounded-xl bg-info/10 border border-info/20">
                            <span className="text-[10px] text-muted-foreground block">SpO2</span>
                            <span className="font-bold text-foreground">{serving.vitals.spo2}%</span>
                          </div>
                        )}
                        {serving.vitals.temperatureF && (
                          <div className="p-2 rounded-xl bg-warning/10 border border-warning/20">
                            <span className="text-[10px] text-muted-foreground block">Temp</span>
                            <span className="font-bold text-foreground">{serving.vitals.temperatureF}°F</span>
                          </div>
                        )}
                        {serving.vitals.weightKg && (
                          <div className="p-2 rounded-xl bg-success/10 border border-success/20">
                            <span className="text-[10px] text-muted-foreground block">Weight</span>
                            <span className="font-bold text-foreground">{serving.vitals.weightKg} kg</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground italic py-1">
                        No vitals recorded yet. Click &quot;+ Record Vitals&quot; to log BP, pulse, temp, SpO2.
                      </p>
                    )}
                  </div>

                  {/* Digital Rx / Advice Slip Box */}
                  {allowDigitalRx ? (
                  <div className="rounded-2xl border border-border/80 bg-card p-3.5 shadow-2xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                          <Pill className="size-3.5 text-success" />
                          <span>Digital Rx & Advice</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPrescriptionOpen(true)}
                          className="text-[11px] font-semibold text-success hover:underline cursor-pointer"
                        >
                          {serving.digitalRx ? "Edit Rx" : "+ Prescribe"}
                        </button>
                      </div>

                      {serving.digitalRx && serving.digitalRx.medicines.length > 0 ? (
                        <div className="space-y-1">
                          <p className="text-[11px] font-semibold text-foreground line-clamp-1">
                            Dx: {serving.digitalRx.diagnosis || "Consultation Completed"}
                          </p>
                          <div className="text-[11px] text-muted-foreground line-clamp-2">
                            {serving.digitalRx.medicines.map((m) => m.medicineName).join(", ")}
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground italic py-1">
                          Create a 1-minute digital prescription. Save & Send Rx sends the medicines and advice on WhatsApp.
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 mt-2 pt-2 border-t border-border/50">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setPrescriptionOpen(true)}
                        className="flex-1 h-8 text-xs font-semibold bg-success hover:bg-success text-white gap-1.5"
                      >
                        <Pill className="size-3.5" />
                        <span>{serving.digitalRx ? "Review Prescription" : "1-Min Digital Rx"}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setPrintOpen(true)}
                        className="h-8 text-xs px-2.5 border-border/70 text-muted-foreground hover:text-foreground"
                        title="Print Token Slip"
                      >
                        <Printer className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                  ) : (
                    <div className="rounded-2xl border border-border/80 bg-card p-3.5 shadow-2xs flex items-center justify-center">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setPrintOpen(true)}
                        className="h-8 text-xs px-2.5 border-border/70 text-muted-foreground hover:text-foreground"
                        title="Print Token Slip"
                      >
                        <Printer className="size-3.5" />
                        <span className="ml-1.5">Print Token Slip</span>
                      </Button>
                    </div>
                  )}
                </div>

                {/* Doctor Clinical Scratchpad */}
                <div className="mt-5 rounded-2xl border border-border/70 bg-card/70 p-4 shadow-2xs backdrop-blur-xs">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <FileText className="size-3.5 text-primary" />
                      <span className="text-xs font-semibold tracking-wide text-foreground">
                        Doctor Scratchpad & Consultation Notes
                      </span>
                    </div>
                    {doctorNotes && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(doctorNotes);
                          setNotesCopied(true);
                          setTimeout(() => setNotesCopied(false), 2000);
                        }}
                        className="flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                      >
                        {notesCopied ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
                        <span>{notesCopied ? "Copied" : "Copy Notes"}</span>
                      </button>
                    )}
                  </div>

                  <textarea
                    rows={2}
                    value={doctorNotes}
                    onChange={(e) => setDoctorNotes(e.target.value)}
                    placeholder="Jot down quick clinical observations, blood pressure, vitals, or prescription reminders..."
                    className="w-full resize-none rounded-xl border border-border/70 bg-background/80 p-2.5 text-xs outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all"
                  />

                  {/* Preset quick notes chips */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[
                      "Prescription issued",
                      "Follow up in 7 days",
                      "Routine checkup OK",
                      "Blood work ordered",
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setDoctorNotes((prev) => (prev ? `${prev} • ${preset}` : preset));
                        }}
                        className="rounded-lg border border-border/60 bg-muted/40 px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
                      >
                        + {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-6 py-4">
                <p className="text-base font-semibold text-foreground">Room is free</p>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  Call the next patient when you are ready.
                </p>
              </div>
            )}
          </div>

          {/* Quick Doctor Controls */}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center border-t border-border/60 pt-5">
            <Button
              className="action min-h-11 flex-none sm:flex-1 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-brand flex items-center justify-center gap-2"
              type="button"
              disabled={!doctorId || next.isPending || (totalWaiting === 0 && !serving)}
              onClick={() => next.mutate()}
            >
              {next.isPending ? (
                <span className="flex items-center gap-2">
                  <span className="size-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Calling next patient…
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Play className="size-4 fill-current" />
                  <span>{serving ? "Finish & call next" : "Call Next Patient"}</span>
                  <ArrowRight className="size-4 ml-1" />
                </span>
              )}
            </Button>

            <Button
              className="action border-border/80 text-foreground font-medium flex items-center gap-2"
              type="button"
              variant="outline"
              onClick={() => setDelayOpen(true)}
            >
              <BellRing className="size-4 text-warning" />
              <span>Running late</span>
            </Button>

            {(queue.data?.delayMinutes ?? 0) > 0 ? (
              <Button
                className="action border-border/80 text-foreground font-medium"
                type="button"
                variant="outline"
                disabled={clearDelay.isPending}
                onClick={() => clearDelay.mutate()}
              >
                Back on time ({queue.data?.delayMinutes} min)
              </Button>
            ) : null}
          </div>
        </Panel>

        {/* Up Next Waiting Stream & Upcoming Peek */}
        <div className="flex flex-col gap-5">
          {/* Next Patient Peek Spotlight */}
          {nextPatient && (
            <div className="glass-card relative overflow-hidden rounded-2xl border border-warning/25 bg-warning/5 p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex size-2 rounded-full bg-warning animate-ping" />
                  <p className="text-[11px] font-semibold tracking-wider text-warning uppercase">
                    Up Next Outside Room
                  </p>
                </div>
                <span className="font-display text-xl font-bold text-warning tabular-nums">
                  #{nextPatient.tokenNo}
                </span>
              </div>

              <div className="mt-2 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-foreground">{nextPatient.patientName}</p>
                  <p className="text-xs text-muted-foreground">
                    {[
                      nextPatient.gender ? (nextPatient.gender.charAt(0).toUpperCase() + nextPatient.gender.slice(1)) : null,
                      nextPatient.age ? `Age ${nextPatient.age}` : "Age not specified",
                      `Waited ${nextPatient.waitLabel}`
                    ].filter(Boolean).join(" • ")}
                  </p>
                </div>
                <div className="rounded-xl border border-warning/20 bg-background/80 px-2.5 py-1 text-[11px] font-semibold text-foreground">
                  Ready at door
                </div>
              </div>
            </div>
          )}

          {/* Upcoming Queue Pipeline */}
          <section className="flex min-h-0 flex-1 flex-col rounded-3xl border border-border/80 bg-card/90 p-5 shadow-xs backdrop-blur-md sm:p-6">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/50 pb-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Users className="size-4 shrink-0 text-primary" />
                  <h4 className="font-display text-base font-bold text-foreground">Waiting Pipeline</h4>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                  {doctorName} · today&apos;s open tokens
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary tabular-nums">
                  {totalWaiting} waiting
                </span>
                {doneToday > 0 ? (
                  <span className="rounded-full border border-border/70 bg-muted/50 px-2.5 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                    {doneToday} done
                  </span>
                ) : null}
              </div>
            </div>

            <div className="mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">
              <div className="flex flex-col gap-2.5">
                {queue.isPending ? (
                  <>
                    {[0, 1, 2, 3].map((row) => (
                      <div key={row} className="flex items-center gap-3 rounded-2xl border border-border/70 p-3">
                        <Skeleton className="h-8 w-12 shrink-0 rounded-lg" />
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <Skeleton className="h-4 w-32 max-w-full" />
                          <Skeleton className="h-3 w-20" />
                        </div>
                      </div>
                    ))}
                  </>
                ) : queue.isError ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <AlertTriangle className="size-7 text-warning" />
                    <p className="mt-2 text-sm font-semibold text-foreground">Could not load the queue</p>
                    <p className="mt-1 text-xs text-muted-foreground">Refresh or open Queue board once, then come back.</p>
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-3 h-9 text-xs"
                      onClick={() => void queryClient.invalidateQueries({ queryKey: ["queue"] })}
                    >
                      Retry
                    </Button>
                  </div>
                ) : upcoming.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <CheckCircle2 className="size-8 text-success/70" />
                    <p className="mt-3 text-sm font-semibold text-foreground">Waiting list is clear</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {doneToday > 0
                        ? `${doneToday} patient${doneToday === 1 ? "" : "s"} finished today. New tokens for this doctor will show here.`
                        : "Issue a walk-in or book for today to fill this lane."}
                    </p>
                  </div>
                ) : (
                  upcoming.map((card, index) => (
                    <div
                      key={card.id}
                      className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-border/70 bg-card/60 p-3 shadow-2xs transition-all card-interactive hover:border-primary/40 hover:bg-card"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-[11px] font-bold tabular-nums text-muted-foreground">
                          {index + 1}
                        </span>
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 font-display text-base font-bold text-primary">
                          #{card.tokenNo}
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-foreground">
                            <span className="truncate">{card.patientName}</span>
                            {card.paymentStatus === "pending" ? (
                              <span className="shrink-0 rounded-md bg-warning/15 px-1.5 py-0.5 text-[10px] font-bold text-warning">₹ pending</span>
                            ) : null}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {[
                              card.gender ? (card.gender === "male" ? "M" : card.gender === "female" ? "F" : "O") : null,
                              card.age ? `Age ${card.age}` : "Age —",
                              card.waitLabel,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 rounded-md border border-border/60 bg-muted/50 px-2 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
                        {card.status.replace("_", " ")}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="mt-4 flex shrink-0 items-center justify-between border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
              <span>Average consult: {avgMinutes}m/patient</span>
              <span className="font-semibold text-primary">OPD Desk Active</span>
            </div>
          </section>
        </div>
      </div>

      {/* Delay Broadcast Modal */}
      <Modal
        open={delayOpen}
        title="Broadcast Room Delay"
        description="Notify all waiting patients automatically via WhatsApp so they don't crowd the waiting lobby."
        onClose={() => setDelayOpen(false)}
      >
        <form
          className="flex flex-col gap-4 mt-2"
          onSubmit={(event) => {
            event.preventDefault();
            delay.mutate(undefined, { onSuccess: () => setDelayOpen(false) });
          }}
        >
          {/* Quick preset buttons */}
          <div>
            <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              Select Delay Minutes
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[10, 15, 30, 45].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMinutes(preset)}
                  className={cn(
                    "rounded-xl border py-2.5 text-xs font-semibold transition-all duration-150",
                    minutes === preset
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-border/80 bg-card hover:bg-muted text-foreground",
                  )}
                >
                  +{preset}m
                </button>
              ))}
            </div>
          </div>

          <label className="label">
            Custom Minutes
            <input
              className="field"
              type="number"
              min={5}
              max={180}
              value={minutes}
              aria-label="Delay minutes"
              onChange={(event) => setMinutes(Number(event.target.value))}
            />
          </label>

          {/* WhatsApp Preview */}
          <div className="rounded-2xl border border-success/20 bg-success/5 p-3.5 text-xs">
            <span className="font-semibold text-success flex items-center gap-1.5">
              <MessageCircle className="size-4" />
              WhatsApp Message Preview:
            </span>
            <p className="mt-1.5 text-foreground leading-relaxed italic bg-card/70 rounded-xl p-2.5 border border-border/50">
              &quot;Notice: {doctorName} is running approximately {minutes} minutes behind schedule. We will message you when your turn nears.&quot;
            </p>
          </div>

          {error ? <ErrorText>{error}</ErrorText> : null}

          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end border-t border-border/50 pt-3">
            <Button className="action w-full sm:w-fit" type="button" variant="ghost" onClick={() => setDelayOpen(false)}>
              Cancel
            </Button>
            <Button
              className="action w-full sm:w-fit font-semibold bg-warning hover:bg-warning text-white shadow-sm"
              type="submit"
              disabled={delay.isPending}
            >
              {delay.isPending ? "Broadcasting…" : `Broadcast ${minutes} min Delay`}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Clinical Modals */}
      <VitalsModal
        card={vitalsOpen ? serving : null}
        onClose={() => setVitalsOpen(false)}
      />

      <PrescriptionModal
        card={allowDigitalRx && prescriptionOpen ? serving : null}
        onClose={() => setPrescriptionOpen(false)}
      />

      <ThermalReceiptModal
        card={printOpen ? serving : null}
        doctorName={doctorName}
        doctorId={doctorId}
        clinicName={session.data?.clinic?.name}
        clinicSlug={session.data?.clinic?.slug}
        currencySymbol={currencySymbol}
        dateFormat={dateFormat}
        timezone={timezone}
        onClose={() => setPrintOpen(false)}
      />
    </Page>
  );
}

