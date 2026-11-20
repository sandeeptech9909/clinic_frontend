"use client";

import { bookingSourceLabel } from "@/lib/booking-source";
import { Select } from "@/components/ui/select";
import dynamic from "next/dynamic";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { useSelectedDoctor } from "@/api/desk/desk";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { useClinicToday } from "@/lib/clinic-clock";
import { callNext, pauseQueue, sendDelay } from "@/api/doctor/doctor.api";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { queueQuery, remindPatient, type QueueCard } from "@/api/queue/queue.api";
import { toast } from "@/components/ui/toaster";
import { canRemind, turnStatus } from "@/lib/turn-status";
import { ErrorText, Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Hourglass,
  MessageCircle,
  Pause,
  Pencil,
  Pill,
  Play,
  Printer,
  Timer,
  Users,
  Volume2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DutySwitch } from "@/features/doctors/duty-switch";
import { PendingPayment } from "./pending-payment";

// Opened on demand: loaded when first shown, not with the page.
const VitalsModal = dynamic(() => import("@/components/queue/vitals-modal").then((mod) => mod.VitalsModal), { ssr: false });
const PrescriptionModal = dynamic(() => import("@/components/queue/prescription-modal").then((mod) => mod.PrescriptionModal), { ssr: false });
const ThermalReceiptModal = dynamic(() => import("@/components/queue/thermal-receipt-modal").then((mod) => mod.ThermalReceiptModal), { ssr: false });

function sourceLabel(source: QueueCard["source"], online?: boolean) {
  return bookingSourceLabel(source, online) ?? "Walk-in";
}

function sourceTone(source: QueueCard["source"]) {
  if (source === "whatsapp") return "bg-success/12 text-success";
  if (source === "web") return "bg-primary/10 text-primary";
  return "bg-muted text-muted-foreground";
}

function WaitingRow({
  card,
  index,
  isNext,
  onRemind,
  reminding,
}: {
  card: QueueCard;
  index: number;
  isNext: boolean;
  onRemind: (card: QueueCard) => void;
  reminding: boolean;
}) {
  const status = turnStatus(card);
  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-2xl border px-3 py-3 transition-colors",
        isNext
          ? "border-primary/35 bg-primary/[0.06] shadow-sm"
          : "border-border/70 bg-card hover:border-primary/25 hover:bg-muted/20",
      )}
    >
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-xl text-[11px] font-bold tabular-nums",
          isNext ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
        )}
      >
        {index + 1}
      </span>
      <div
        className={cn(
          "grid size-12 shrink-0 place-items-center rounded-2xl font-bold tabular-nums",
          isNext ? "bg-primary/15 text-primary text-lg" : "bg-muted/80 text-foreground text-base",
        )}
      >
        #{card.tokenNo}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="truncate text-sm font-semibold text-foreground">{card.patientName}</p>
          {card.priority === "emergency" ? (
            <span className="rounded-md bg-destructive/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-destructive">
              Emergency
            </span>
          ) : card.priority === "high" ? (
            <span className="rounded-md bg-warning/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-warning">
              High
            </span>
          ) : null}
          {card.paymentStatus === "pending" ? (
            <span className="rounded-md bg-warning/15 px-1.5 py-0.5 text-[10px] font-bold text-warning">
              ₹ pending
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
          {[
            card.gender === "male" ? "M" : card.gender === "female" ? "F" : card.gender === "other" ? "O" : null,
            card.age != null ? `Age ${card.age}` : null,
            card.waitLabel ? `Waited ${card.waitLabel}` : null,
            card.patientReply === "coming" ? "Coming" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {status ? <p className={cn("mt-0.5 truncate text-[11px] font-semibold", status.tone)}>{status.text}</p> : null}
      </div>
      {canRemind(card) ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 shrink-0 gap-1 px-2 text-[11px]"
          loading={reminding}
          onClick={() => onRemind(card)}
          title={`Ask ${card.patientName} on WhatsApp to come in now`}
        >
          <BellRing className="size-3.5" />
          Remind
        </Button>
      ) : null}
      <span className={cn("shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold", sourceTone(card.source))}>
        {sourceLabel(card.source, card.online)}
      </span>
    </li>
  );
}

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
  const queue = useQuery({
    ...queueQuery(doctorId, today),
    refetchInterval: doctorId ? 8_000 : false,
  });
  const queryClient = useQueryClient();
  const [minutes, setMinutes] = useState(15);
  const [delayOpen, setDelayOpen] = useState(false);
  // Pausing asks how long, so the waiting patients are told something true.
  const [pauseOpen, setPauseOpen] = useState(false);
  const [error, setError] = useState("");
  const [vitalsOpen, setVitalsOpen] = useState(false);
  const [prescriptionOpen, setPrescriptionOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [doctorNotes, setDoctorNotes] = useState("");
  const [notesCopied, setNotesCopied] = useState(false);
  const [callingNotice, setCallingNotice] = useState<string | null>(null);

  const serving = queue.data?.nowServing ?? null;
  const servingId = serving?.id;

  useEffect(() => {
    if (!servingId) {
      setElapsedSeconds(0);
      return;
    }
    const interval = setInterval(() => setElapsedSeconds((prev) => prev + 1), 1000);
    return () => clearInterval(interval);
  }, [servingId]);

  const next = useMutation({
    mutationFn: () => callNext(doctorId),
    onSuccess: async () => {
      setError("");
      setDoctorNotes("");
      setCallingNotice("Calling next patient into the room…");
      setTimeout(() => setCallingNotice(null), 4000);
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not move the queue"),
  });

  // Rounds or a break: the room stays empty and nobody is called until the doctor resumes.
  const pause = useMutation({
    mutationFn: (input: { paused: boolean; finishCurrent?: boolean; callNext?: boolean; backInMinutes?: number | null }) =>
      pauseQueue(doctorId, {
        paused: input.paused,
        finishCurrent: input.finishCurrent,
        note: input.paused ? "Rounds" : null,
        backInMinutes: input.paused ? (input.backInMinutes ?? null) : undefined,
      }).then(async (result) => {
        if (!input.paused && input.callNext) await callNext(doctorId);
        return result;
      }),
    onSuccess: async (result, input) => {
      setError("");
      setPauseOpen(false);
      if (input.paused) setDoctorNotes("");
      if (result.told > 0) {
        toast.success(
          input.paused
            ? `${result.told} waiting ${result.told === 1 ? "patient is" : "patients are"} told on WhatsApp that you stepped out.`
            : `${result.told} ${result.told === 1 ? "patient" : "patients"} at the front ${result.told === 1 ? "is" : "are"} asked to come in now.`,
        );
      }
      if (!input.paused && input.callNext) {
        setCallingNotice("Calling next patient into the room…");
        setTimeout(() => setCallingNotice(null), 4000);
      }
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not change the queue"),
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
  const nextPatient = waitingList[0] ?? null;
  const remind = useMutation({
    mutationFn: (card: QueueCard) => remindPatient(card.id),
    onSuccess: async (result, card) => {
      toast.success(result.alreadySent ? `${card.patientName} was already asked to come in.` : `${card.patientName} is asked on WhatsApp to come in now.`);
      await queryClient.invalidateQueries({ queryKey: ["queue"] });
    },
    onError: (error) => toast.error(error),
  });
  const currentDoctor = doctors.data?.find((doctor) => doctor.id === doctorId);
  const doctorName = currentDoctor?.name ?? "Doctor";
  const totalWaiting = waitingList.length;
  const doneToday = queue.data?.done.length ?? 0;
  const avgMinutes = currentDoctor?.avgConsultMinutes ?? 10;
  const onDuty = currentDoctor?.onDuty !== false;
  const delayMinutes = queue.data?.delayMinutes ?? 0;
  // This doctor's money today, from the queue already on screen: paid fees, and fees owed by patients already seen.
  const money = useMemo(() => {
    const cards = [...(queue.data?.nowServing ? [queue.data.nowServing] : []), ...(queue.data?.waiting ?? []), ...(queue.data?.done ?? [])];
    let collected = 0;
    let pending = 0;
    for (const card of cards) {
      const fee = card.consultationFee ?? 0;
      if (fee <= 0 || card.status === "cancelled") continue;
      if (card.paymentStatus === "paid") collected += fee;
      else if (card.paymentStatus === "pending" && (card.status === "done" || card.status === "in_consultation" || card.status === "arrived")) pending += fee;
    }
    return { collected, pending };
  }, [queue.data]);
  const paused = queue.data?.paused ?? null;
  const pausedAt = paused
    ? new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: timezone }).format(new Date(paused.since))
    : "";
  const estWait = totalWaiting * avgMinutes + delayMinutes;
  const canEditProfile =
    session.data?.role === "owner" ||
    (session.data?.role === "doctor" && session.data.doctorId === doctorId);

  const elapsedMins = Math.floor(elapsedSeconds / 60);
  const elapsedSecs = elapsedSeconds % 60;
  const formattedTimer = `${String(elapsedMins).padStart(2, "0")}:${String(elapsedSecs).padStart(2, "0")}`;
  const isOvertime = elapsedMins >= avgMinutes;

  return (
    <Page className="gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Doctor desk</p>
          <h1 className="mt-0.5 truncate text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {doctorName}
          </h1>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {[currentDoctor?.specialty, currentDoctor?.roomNumber ? `Room ${currentDoctor.roomNumber}` : null]
              .filter(Boolean)
              .join(" · ") || "Today's OPD queue"}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {session.data?.role === "owner" && currentDoctor ? (
            <DutySwitch doctorId={currentDoctor.id} onDuty={currentDoctor.onDuty} />
          ) : null}
          {canEditProfile && currentDoctor ? (
            <Link
              href={`/app/doctors/${currentDoctor.id}/edit`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted"
            >
              <Pencil className="size-3.5" />
              Profile
            </Link>
          ) : null}
          {!locked && activeDoctors.length > 1 ? (
            <Select
              wrapperClassName="w-auto max-w-[14rem]"
              className="h-9 sm:h-9"
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              aria-label="Select doctor"
            >
              {activeDoctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.isActive ? "" : " (inactive)"}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
      </div>

      {callingNotice ? (
        <div className="flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/8 px-3 py-2 text-xs font-medium text-primary">
          <Volume2 className="size-4" />
          <span>{callingNotice}</span>
        </div>
      ) : null}

      {currentDoctor && !onDuty ? (
        <div className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs font-medium text-warning">
          {session.data?.role === "owner" ? "This doctor is off duty" : "You are off duty"}: patients cannot book on
          WhatsApp or QR. Existing visits stay in the queue.
        </div>
      ) : null}

      {error ? <ErrorText>{error}</ErrorText> : null}

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-2xl border border-border/70 bg-card px-3.5 py-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">In room</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-primary">
            {serving ? `#${serving.tokenNo}` : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-primary/20 bg-primary/[0.06] px-3.5 py-3">
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-primary">
            <Users className="size-3" />
            Waiting
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-primary">{totalWaiting}</p>
        </div>
        <div className="rounded-2xl border border-border/70 bg-card px-3.5 py-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Done today</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-foreground">{doneToday}</p>
        </div>
        <div className="rounded-2xl border border-border/70 bg-card px-3.5 py-3">
          <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            <Hourglass className="size-3" />
            Est. wait
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-foreground">
            {totalWaiting > 0 ? `~${estWait}m` : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-success/25 bg-success/[0.07] px-3.5 py-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-success">Collected today</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-foreground">₹{money.collected.toLocaleString("en-IN")}</p>
        </div>
        <div className={cn("rounded-2xl border px-3.5 py-3", money.pending > 0 ? "border-warning/30 bg-warning/10" : "border-border/70 bg-card")}>
          <p className={cn("text-[10px] font-bold uppercase tracking-wide", money.pending > 0 ? "text-warning" : "text-muted-foreground")}>Fee pending</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-foreground">₹{money.pending.toLocaleString("en-IN")}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(20rem,0.95fr)]">
        {/* Now serving */}
        <section className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-3 sm:px-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Now in room</p>
              <p className="text-sm font-semibold text-foreground">
                {serving ? "Consultation in progress" : "Room is free"}
              </p>
            </div>
            {serving ? (
              <div
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-bold",
                  isOvertime
                    ? "border-warning/40 bg-warning/15 text-warning"
                    : "border-primary/30 bg-primary/10 text-primary",
                )}
              >
                <Timer className="size-3.5" />
                <span className="tabular-nums">{formattedTimer}</span>
              </div>
            ) : null}
          </div>

          <div className="px-4 py-4 sm:px-5 sm:py-5">
            {queue.isPending ? (
              <div className="space-y-3">
                <Skeleton className="h-12 w-28 rounded-2xl" />
                <Skeleton className="h-7 w-48" />
                <Skeleton className="h-24 rounded-2xl" />
              </div>
            ) : serving ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-end gap-3">
                  <p className="text-5xl font-bold leading-none tracking-tight text-primary tabular-nums">
                    #{serving.tokenNo}
                  </p>
                  <div className="min-w-0 pb-1">
                    <h2 className="truncate text-xl font-semibold tracking-tight text-foreground">
                      {serving.patientName}
                    </h2>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">
                      {[
                        serving.gender ? serving.gender : null,
                        serving.age != null ? `Age ${serving.age}` : null,
                        serving.waitLabel ? `Waited ${serving.waitLabel}` : null,
                        sourceLabel(serving.source, serving.online),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </div>

                {serving.priority === "emergency" ? (
                  <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-bold text-destructive">
                    <AlertTriangle className="size-4 shrink-0" />
                    Emergency case
                  </div>
                ) : null}

                {serving.paymentStatus === "pending" ? (
                  <PendingPayment
                    key={serving.id}
                    appointmentId={serving.id}
                    fee={serving.consultationFee}
                    advancePaidInr={serving.advancePaidInr}
                    currencySymbol={currencySymbol}
                  />
                ) : null}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-border/70 bg-muted/15 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-foreground">
                        <Activity className="size-3.5 text-destructive" />
                        Vitals
                      </span>
                      <button
                        type="button"
                        onClick={() => setVitalsOpen(true)}
                        className="text-[11px] font-semibold text-primary hover:underline"
                      >
                        {serving.vitals ? "Edit" : "+ Add"}
                      </button>
                    </div>
                    {serving.vitals && Object.values(serving.vitals).some((v) => v != null) ? (
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {serving.vitals.bpSystolic ? (
                          <span className="rounded-lg bg-background px-2 py-1 font-semibold">
                            BP {serving.vitals.bpSystolic}/{serving.vitals.bpDiastolic || "—"}
                          </span>
                        ) : null}
                        {serving.vitals.pulse ? (
                          <span className="rounded-lg bg-background px-2 py-1 font-semibold">
                            Pulse {serving.vitals.pulse}
                          </span>
                        ) : null}
                        {serving.vitals.spo2 ? (
                          <span className="rounded-lg bg-background px-2 py-1 font-semibold">
                            SpO2 {serving.vitals.spo2}%
                          </span>
                        ) : null}
                        {serving.vitals.temperatureF ? (
                          <span className="rounded-lg bg-background px-2 py-1 font-semibold">
                            {serving.vitals.temperatureF}°F
                          </span>
                        ) : null}
                        {serving.vitals.weightKg ? (
                          <span className="rounded-lg bg-background px-2 py-1 font-semibold">
                            {serving.vitals.weightKg} kg
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted-foreground">No vitals yet</p>
                    )}
                  </div>

                  <div className="rounded-2xl border border-border/70 bg-muted/15 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-foreground">
                        <Pill className="size-3.5 text-success" />
                        {allowDigitalRx ? "Rx" : "Slip"}
                      </span>
                      <div className="flex items-center gap-2">
                        {allowDigitalRx ? (
                          <button
                            type="button"
                            onClick={() => setPrescriptionOpen(true)}
                            className="text-[11px] font-semibold text-success hover:underline"
                          >
                            {serving.digitalRx ? "Edit" : "+ Prescribe"}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setPrintOpen(true)}
                          className="text-[11px] font-semibold text-muted-foreground hover:text-foreground"
                          title="Print token"
                        >
                          <Printer className="size-3.5" />
                        </button>
                      </div>
                    </div>
                    {allowDigitalRx ? (
                      serving.digitalRx?.medicines?.length ? (
                        <p className="line-clamp-2 text-[11px] text-muted-foreground">
                          {serving.digitalRx.diagnosis ? `Dx: ${serving.digitalRx.diagnosis} · ` : ""}
                          {serving.digitalRx.medicines.map((m) => m.medicineName).join(", ")}
                        </p>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">No prescription yet</p>
                      )
                    ) : (
                      <p className="text-[11px] text-muted-foreground">Print token slip if needed</p>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-border/70 bg-muted/10 p-3">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-foreground">
                      <FileText className="size-3.5 text-primary" />
                      Notes
                    </span>
                    {doctorNotes ? (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(doctorNotes);
                          setNotesCopied(true);
                          setTimeout(() => setNotesCopied(false), 2000);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary"
                      >
                        {notesCopied ? <Check className="size-3" /> : <Copy className="size-3" />}
                        {notesCopied ? "Copied" : "Copy"}
                      </button>
                    ) : null}
                  </div>
                  <textarea
                    rows={2}
                    value={doctorNotes}
                    onChange={(e) => setDoctorNotes(e.target.value)}
                    placeholder="Quick clinical notes…"
                    className="w-full resize-none rounded-xl border border-border/70 bg-background p-2.5 text-xs outline-none focus:border-primary"
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-start py-6">
                <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
                  <CheckCircle2 className="size-6" />
                </span>
                <p className="mt-3 text-base font-semibold text-foreground">No one in the room</p>
                <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">
                  {nextPatient
                    ? `Next outside: #${nextPatient.tokenNo} · ${nextPatient.patientName}`
                    : "Waiting list is empty. New walk-ins and bookings will show on the right."}
                </p>
              </div>
            )}
          </div>

          {paused ? (
            <div className="flex flex-col gap-2 border-t border-warning/30 bg-warning/10 px-4 py-3 sm:px-5" role="status">
              <div className="flex items-start gap-2.5">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-warning/20 text-warning">
                  <Pause className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">Queue paused since {pausedAt}</p>
                  <p className="text-[12px] text-muted-foreground">
                    Nobody is called in until you resume. {totalWaiting > 0 ? `${totalWaiting} waiting keep their places.` : ""} Patients see that the doctor has stepped out.
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  className="h-11 flex-1 gap-2 font-semibold shadow-brand"
                  disabled={!doctorId || pause.isPending || totalWaiting === 0}
                  onClick={() => pause.mutate({ paused: false, callNext: true })}
                >
                  <Play className="size-4 fill-current" />
                  {pause.isPending ? "Resuming…" : "Resume & call next"}
                  <ArrowRight className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 font-semibold"
                  disabled={pause.isPending}
                  onClick={() => pause.mutate({ paused: false })}
                >
                  Resume only
                </Button>
              </div>
            </div>
          ) : (
          <div className="flex flex-col gap-2 border-t border-border/60 bg-muted/15 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
            <Button
              className="h-11 flex-1 gap-2 font-semibold shadow-brand"
              type="button"
              disabled={!doctorId || next.isPending || (totalWaiting === 0 && !serving)}
              onClick={() => next.mutate()}
            >
              {next.isPending ? (
                "Calling…"
              ) : (
                <>
                  <Play className="size-4 fill-current" />
                  {serving ? "Finish & call next" : "Call next patient"}
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-2 font-semibold"
              onClick={() => setDelayOpen(true)}
            >
              <BellRing className="size-4 text-warning" />
              Running late
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 gap-2 font-semibold"
              disabled={!doctorId || pause.isPending}
              title="For rounds or a break: nobody is called in until you resume"
              onClick={() => setPauseOpen(true)}
            >
              <Pause className="size-4" />
              {serving ? "Finish & pause" : "Pause queue"}
            </Button>
            {delayMinutes > 0 ? (
              <Button
                type="button"
                variant="outline"
                className="h-11 font-semibold"
                disabled={clearDelay.isPending}
                onClick={() => clearDelay.mutate()}
              >
                Clear delay ({delayMinutes}m)
              </Button>
            ) : null}
          </div>
          )}
        </section>

        {/* Waiting list — hero */}
        <section className="flex min-h-[28rem] flex-col overflow-hidden rounded-3xl border border-border/70 bg-card shadow-sm xl:min-h-[36rem]">
          <div className="border-b border-border/60 px-4 py-3.5 sm:px-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-primary">Waiting</p>
                <h2 className="text-base font-semibold tracking-tight text-foreground">
                  {totalWaiting === 0
                    ? "No one waiting"
                    : `${totalWaiting} patient${totalWaiting === 1 ? "" : "s"} outside`}
                </h2>
                <p className="mt-0.5 text-[12px] text-muted-foreground">
                  {avgMinutes} min slot
                  {delayMinutes > 0 ? ` · +${delayMinutes}m delay` : ""}
                  {totalWaiting > 0 ? ` · ~${estWait}m total` : ""}
                </p>
              </div>
              <span className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-sm font-bold tabular-nums text-primary">
                {totalWaiting}
              </span>
            </div>

            {nextPatient ? (
              <div className="mt-3 flex items-center gap-3 rounded-2xl border border-primary/25 bg-primary/[0.05] px-3 py-2.5">
                <span className="grid size-10 place-items-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">
                  #{nextPatient.tokenNo}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-primary">Up next</p>
                  <p className="truncate text-sm font-semibold text-foreground">{nextPatient.patientName}</p>
                </div>
                {canRemind(nextPatient) ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 shrink-0 gap-1 px-2.5 text-[11px]"
                    loading={remind.isPending && remind.variables?.id === nextPatient.id}
                    onClick={() => remind.mutate(nextPatient)}
                  >
                    <BellRing className="size-3.5" />
                    Ask to come in
                  </Button>
                ) : (
                  <span className={cn("shrink-0 text-[11px] font-semibold", turnStatus(nextPatient)?.tone ?? "text-muted-foreground")}>
                    {turnStatus(nextPatient)?.text ?? (nextPatient.waitLabel || "Ready")}
                  </span>
                )}
              </div>
            ) : null}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4">
            {queue.isPending ? (
              <ul className="space-y-2">
                {[0, 1, 2, 3, 4].map((row) => (
                  <li key={row} className="flex items-center gap-3 rounded-2xl border border-border/70 p-3">
                    <Skeleton className="size-8 rounded-xl" />
                    <Skeleton className="size-12 rounded-2xl" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </li>
                ))}
              </ul>
            ) : queue.isError ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <AlertTriangle className="size-7 text-warning" />
                <p className="mt-2 text-sm font-semibold text-foreground">Could not load waiting list</p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 h-9 text-xs"
                  onClick={() => void queryClient.invalidateQueries({ queryKey: ["queue"] })}
                >
                  Retry
                </Button>
              </div>
            ) : waitingList.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
                <span className="grid size-14 place-items-center rounded-3xl bg-success/10 text-success">
                  <Users className="size-6" />
                </span>
                <p className="mt-3 text-sm font-semibold text-foreground">Lobby is clear</p>
                <p className="mt-1 max-w-[16rem] text-[12px] leading-relaxed text-muted-foreground">
                  {doneToday > 0
                    ? `${doneToday} finished today. New walk-ins and bookings for ${doctorName} appear here.`
                    : `Walk-ins and appointments for ${doctorName} will show in this list.`}
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {waitingList.map((card, index) => (
                  <WaitingRow
                    key={card.id}
                    card={card}
                    index={index}
                    isNext={index === 0}
                    onRemind={(row) => remind.mutate(row)}
                    reminding={remind.isPending && remind.variables?.id === card.id}
                  />
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-border/60 px-4 py-2.5 text-[11px] text-muted-foreground sm:px-5">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" />
              Auto-refreshes
            </span>
            <span className="font-semibold text-primary">{onDuty ? "On duty" : "Off duty"}</span>
          </div>
        </section>
      </div>

      <Modal
        open={pauseOpen}
        title={serving ? "Finish & pause the queue" : "Pause the queue"}
        description="Nobody is called in until you resume. Waiting patients keep their places and get a WhatsApp that you stepped out."
        onClose={() => setPauseOpen(false)}
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold">Back in about how long?</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                [15, "15 min"],
                [30, "30 min"],
                [60, "1 hour"],
                [null, "Not sure"],
              ] as const
            ).map(([minutes, label]) => (
              <Button
                key={label}
                type="button"
                variant={minutes === 30 ? "default" : "outline"}
                className="h-11 font-semibold"
                loading={pause.isPending && pause.variables?.backInMinutes === minutes}
                disabled={pause.isPending}
                onClick={() => pause.mutate({ paused: true, finishCurrent: Boolean(serving), backInMinutes: minutes })}
              >
                {label}
              </Button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">
            {waitingList.filter((card) => card.status === "booked" && card.hasWhatsApp !== false).length} waiting {""}
            patients away from the clinic will be told. When you resume, the next few are asked to come in.
          </p>
        </div>
      </Modal>

      <Modal
        open={delayOpen}
        title="Broadcast delay"
        description="Notify waiting patients on WhatsApp so they know the room is running behind."
        onClose={() => setDelayOpen(false)}
      >
        <form
          className="mt-2 flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            delay.mutate(undefined, { onSuccess: () => setDelayOpen(false) });
          }}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Minutes</p>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[10, 15, 30, 45].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setMinutes(preset)}
                  className={cn(
                    "rounded-xl border py-2.5 text-xs font-semibold transition-all",
                    minutes === preset
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:bg-muted",
                  )}
                >
                  +{preset}m
                </button>
              ))}
            </div>
          </div>
          <label className="label">
            Custom minutes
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
          <div className="rounded-2xl border border-success/20 bg-success/5 p-3.5 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-success">
              <MessageCircle className="size-4" />
              WhatsApp preview
            </span>
            <p className="mt-1.5 rounded-xl border border-border/50 bg-card/70 p-2.5 italic leading-relaxed text-foreground">
              &quot;Notice: {doctorName} is running about {minutes} minutes behind. We will message you when your turn
              nears.&quot;
            </p>
          </div>
          <div className="flex flex-col gap-2 border-t border-border/50 pt-3 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => setDelayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={delay.isPending} className="bg-warning font-semibold text-white hover:bg-warning">
              {delay.isPending ? "Sending…" : `Broadcast ${minutes} min delay`}
            </Button>
          </div>
        </form>
      </Modal>

      <VitalsModal card={vitalsOpen ? serving : null} onClose={() => setVitalsOpen(false)} />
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
        clinicAddress={session.data?.clinic?.address}
        clinicPhone={session.data?.clinic?.phone}
        currencySymbol={currencySymbol}
        dateFormat={dateFormat}
        timezone={timezone}
        onClose={() => setPrintOpen(false)}
      />
    </Page>
  );
}
