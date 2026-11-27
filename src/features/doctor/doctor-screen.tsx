"use client";

import { Input, labelClass } from "@/components/ui/field";
import { bookingSourceLabel } from "@/lib/booking-source";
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
  CheckCircle2,
  Clock,
  Download,
  History,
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
import { DoctorSelect } from "@/components/ui/doctor-select";
import { openPrescriptionPdf } from "@/api/care/care.api";
import { Card } from "@/features/dashboard/clinic-overview";
import { PendingPayment } from "./pending-payment";
import { VisitNotes } from "./visit-notes";
import { VideoCallButton } from "@/features/patients/components/patient-extras";
import { MedicalAlert, PatientHistoryDrawer } from "@/features/patients/components/patient-history";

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
  isNext,
  onRemind,
  reminding,
}: {
  card: QueueCard;
  isNext: boolean;
  onRemind: (card: QueueCard) => void;
  reminding: boolean;
}) {
  const status = turnStatus(card);
  const meta = [
    card.gender === "male" ? "M" : card.gender === "female" ? "F" : card.gender === "other" ? "O" : null,
    card.age != null ? `${card.age} yrs` : null,
    card.waitLabel ? `waited ${card.waitLabel}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className={cn("flex items-center gap-3 rounded-2xl px-2.5 py-2.5 transition-colors", isNext ? "bg-primary/[0.07] ring-1 ring-primary/25" : "hover:bg-muted/50")}>
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl text-[13px] font-semibold tabular-nums", isNext ? "bg-primary text-primary-foreground" : "bg-muted text-foreground/80")}>
        #{card.tokenNo}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-[13.5px] font-medium text-foreground">
          <span className="truncate">{card.patientName}</span>
          {card.priority === "emergency" ? <span className="shrink-0 rounded bg-destructive/12 px-1 text-[10px] font-bold text-destructive">SOS</span> : null}
          {card.priority === "high" ? <span className="shrink-0 rounded bg-warning/15 px-1 text-[10px] font-bold text-warning">High</span> : null}
        </p>
        <p className="truncate text-[12px] text-muted-foreground">
          {meta || sourceLabel(card.source, card.online)}
          {status ? <span className={cn("ml-1 font-medium", status.tone)}>· {status.text}</span> : null}
        </p>
      </div>
      {card.paymentStatus === "pending" ? <span className="hidden shrink-0 text-[11px] font-medium text-warning sm:inline">₹ due</span> : null}
      {canRemind(card) ? (
        <Button
          type="button"
          size="sm"
          variant={isNext ? "default" : "outline"}
          className="h-8 shrink-0 gap-1 rounded-lg px-2.5 text-[12px]"
          loading={reminding}
          onClick={() => onRemind(card)}
          title={`Ask ${card.patientName} on WhatsApp to come in now`}
        >
          <BellRing className="size-3.5" />
          {isNext ? "Call in" : "Remind"}
        </Button>
      ) : (
        <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium", sourceTone(card.source))}>{sourceLabel(card.source, card.online)}</span>
      )}
    </li>
  );
}

/** A tool in the consultation: icon in a ring, label under it. */
function ToolButton({ icon: Icon, label, onClick, done, tone }: { icon: typeof Activity; label: string; onClick: () => void; done?: boolean; tone?: string }) {
  return (
    <button type="button" onClick={onClick} className="group flex min-w-0 flex-col items-center">
      <span className={cn("relative grid size-12 place-items-center rounded-2xl ring-1 ring-border transition-colors group-hover:bg-muted group-hover:ring-foreground/15 sm:size-14", tone)}>
        <Icon className="size-5" strokeWidth={1.75} />
        {done ? <span className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-success text-white ring-2 ring-card"><CheckCircle2 className="size-3" /></span> : null}
      </span>
      <span className="mt-1.5 truncate text-[12px] text-foreground/80">{label}</span>
    </button>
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
  const [historyOpen, setHistoryOpen] = useState(false);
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

  const vitalChips = serving?.vitals
    ? [
        serving.vitals.bpSystolic ? `BP ${serving.vitals.bpSystolic}/${serving.vitals.bpDiastolic || "—"}` : null,
        serving.vitals.pulse ? `Pulse ${serving.vitals.pulse}` : null,
        serving.vitals.spo2 ? `SpO₂ ${serving.vitals.spo2}%` : null,
        serving.vitals.temperatureF ? `${serving.vitals.temperatureF}°F` : null,
        serving.vitals.weightKg ? `${serving.vitals.weightKg} kg` : null,
      ].filter((chip): chip is string => Boolean(chip))
    : [];

  return (
    <Page>
      {/* Whose desk this is, and their status */}
      <Card className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-3">
        {!locked && activeDoctors.length > 1 ? (
          // The picker is the identity here: one card with the doctor's name, not two.
          <DoctorSelect
            className="min-w-0 sm:w-80"
            label="Doctor desk"
            value={doctorId}
            onChange={setDoctorId}
            options={activeDoctors.map((d) => ({
              id: d.id,
              name: d.name,
              meta: [d.specialty, d.roomNumber ? `Room ${d.roomNumber}` : null].filter(Boolean).join(" · ") || (d.isActive ? null : "Inactive"),
              photoUrl: d.photoUrl,
            }))}
          />
        ) : (
          <div className="flex min-w-0 items-center gap-3 px-1">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-[15px] font-semibold text-primary">
              {doctorName.replace(/^dr\.?\s*/i, "").slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[16px] font-semibold tracking-[-0.02em]">{doctorName}</p>
              <p className="truncate text-[12.5px] text-muted-foreground">{[currentDoctor?.specialty, currentDoctor?.roomNumber ? `Room ${currentDoctor.roomNumber}` : null].filter(Boolean).join(" · ")}</p>
            </div>
          </div>
        )}
        <div className="flex flex-1 flex-wrap items-center gap-2 sm:justify-end">
          <span className="text-[12.5px] text-muted-foreground">{avgMinutes} min a patient</span>
          {session.data?.role === "owner" && currentDoctor ? (
            <DutySwitch doctorId={currentDoctor.id} onDuty={currentDoctor.onDuty} />
          ) : (
            <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold", onDuty ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive")}>
              <span className={cn("size-1.5 rounded-full", onDuty ? "bg-success" : "bg-destructive")} />
              {onDuty ? "On duty" : "Off duty"}
            </span>
          )}
          {canEditProfile && currentDoctor ? (
            <Link href={`/app/doctors/${currentDoctor.id}/edit`} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium ring-1 ring-border hover:bg-muted">
              <Pencil className="size-3.5" />
              Profile
            </Link>
          ) : null}
        </div>
      </Card>

      {callingNotice ? (
        <div className="flex items-center gap-2 rounded-xl bg-primary/8 px-3 py-2 text-[13px] font-medium text-primary">
          <Volume2 className="size-4" />
          {callingNotice}
        </div>
      ) : null}
      {currentDoctor && !onDuty ? (
        <div className="rounded-xl bg-warning/10 px-3 py-2 text-[13px] font-medium text-warning">
          {session.data?.role === "owner" ? "This doctor is off duty" : "You are off duty"}: patients cannot book on WhatsApp or QR. Existing visits stay in the queue.
        </div>
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        {/* The consultation */}
        <Card className="flex flex-col p-0 sm:p-0">
          <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
            <div>
              <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{serving ? "In the room" : "Room is free"}</h2>
              <p className="mt-0.5 text-[13px] text-muted-foreground">{serving ? sourceLabel(serving.source, serving.online) : nextPatient ? `Next outside: #${nextPatient.tokenNo} · ${nextPatient.patientName}` : "Nobody waiting"}</p>
            </div>
            {serving ? (
              <span className={cn("inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-mono text-[13px] font-semibold tabular-nums", isOvertime ? "bg-warning/12 text-warning" : "bg-muted text-foreground")}>
                <Timer className="size-4" />
                {formattedTimer}
              </span>
            ) : null}
          </div>

          <div className="px-5 py-5 sm:px-6">
            {queue.isPending ? (
              <div className="space-y-3">
                <Skeleton className="h-14 w-40 rounded-2xl" />
                <Skeleton className="h-20 rounded-2xl" />
              </div>
            ) : serving ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
                  <p className="text-[52px] leading-none font-semibold tracking-[-0.04em] tabular-nums text-foreground">#{serving.tokenNo}</p>
                  <div className="min-w-0 pb-1">
                    <p className="truncate text-[22px] font-semibold tracking-[-0.02em]">{serving.patientName}</p>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">
                      {[serving.gender, serving.age != null ? `${serving.age} yrs` : null, serving.waitLabel ? `waited ${serving.waitLabel}` : null].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>

                {serving.priority === "emergency" ? (
                  <div className="flex items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2 text-[13px] font-semibold text-destructive">
                    <AlertTriangle className="size-4 shrink-0" />
                    Emergency case
                  </div>
                ) : null}
                <MedicalAlert key={serving.patientId} patientId={serving.patientId} compact onOpenHistory={() => setHistoryOpen(true)} />

                <div className="grid grid-cols-4 gap-2 sm:max-w-md">
                  <ToolButton icon={Activity} label="Vitals" done={vitalChips.length > 0} onClick={() => setVitalsOpen(true)} />
                  {allowDigitalRx ? <ToolButton icon={Pill} label={serving.digitalRx ? "Edit Rx" : "Prescribe"} done={Boolean(serving.digitalRx?.medicines?.length)} onClick={() => setPrescriptionOpen(true)} /> : null}
                  <ToolButton icon={History} label="History" onClick={() => setHistoryOpen(true)} />
                  <ToolButton icon={Printer} label="Print" onClick={() => setPrintOpen(true)} />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl bg-muted/50 p-3.5">
                    <p className="text-[12px] font-medium text-muted-foreground">Vitals</p>
                    {vitalChips.length ? (
                      <p className="mt-1 text-[14px] font-medium text-foreground">{vitalChips.join(" · ")}</p>
                    ) : (
                      <button type="button" onClick={() => setVitalsOpen(true)} className="mt-1 text-[13px] font-medium text-primary hover:underline">
                        Add BP, pulse, weight
                      </button>
                    )}
                  </div>
                  <div className="rounded-2xl bg-muted/50 p-3.5">
                    <p className="text-[12px] font-medium text-muted-foreground">{allowDigitalRx ? "Prescription" : "Slip"}</p>
                    {allowDigitalRx && serving.digitalRx?.medicines?.length ? (
                      <>
                        <p className="mt-1 line-clamp-2 text-[14px] font-medium text-foreground">
                          {serving.digitalRx.diagnosis ? `${serving.digitalRx.diagnosis} · ` : ""}
                          {serving.digitalRx.medicines.map((m) => m.medicineName).join(", ")}
                        </p>
                        <button
                          type="button"
                          onClick={() => openPrescriptionPdf(serving.id).catch(() => toast.error("Could not open the prescription PDF."))}
                          className="mt-2 inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"
                        >
                          <Download className="size-3.5" />
                          Prescription PDF
                        </button>
                      </>
                    ) : allowDigitalRx ? (
                      <button type="button" onClick={() => setPrescriptionOpen(true)} className="mt-1 text-[13px] font-medium text-primary hover:underline">
                        Write the prescription
                      </button>
                    ) : (
                      <p className="mt-1 text-[13px] text-muted-foreground">Print the token slip if needed</p>
                    )}
                  </div>
                </div>

                {serving.paymentStatus === "pending" ? (
                  <PendingPayment key={serving.id} appointmentId={serving.id} fee={serving.consultationFee} advancePaidInr={serving.advancePaidInr} currencySymbol={currencySymbol} />
                ) : null}
                <VideoCallButton key={`video-${serving.id}`} appointmentId={serving.id} patientId={serving.patientId} patientName={serving.patientName} />
                <VisitNotes key={`notes-${serving.id}`} appointmentId={serving.id} patientId={serving.patientId} />
              </div>
            ) : (
              <div className="flex flex-col items-center py-10 text-center">
                <span className="grid size-16 place-items-center rounded-3xl bg-muted text-muted-foreground">
                  <CheckCircle2 className="size-7" />
                </span>
                <p className="mt-4 text-[17px] font-semibold">No one in the room</p>
                <p className="mt-1 max-w-sm text-[13px] text-muted-foreground">
                  {nextPatient ? `#${nextPatient.tokenNo} ${nextPatient.patientName} is next. Call them in when you are ready.` : "The waiting list is empty. New walk-ins and bookings appear on the right."}
                </p>
              </div>
            )}
          </div>

          {paused ? (
            <div className="mt-auto flex flex-col gap-3 border-t border-warning/25 bg-warning/8 px-5 py-4 sm:px-6" role="status">
              <div className="flex items-start gap-2.5">
                <Pause className="mt-0.5 size-4 shrink-0 text-warning" />
                <div>
                  <p className="text-[14px] font-semibold">Queue paused since {pausedAt}</p>
                  <p className="text-[12.5px] text-muted-foreground">Nobody is called in until you resume. {totalWaiting > 0 ? `${totalWaiting} waiting keep their places.` : ""}</p>
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button type="button" className="h-12 flex-1 gap-2 rounded-xl font-semibold shadow-brand" disabled={!doctorId || pause.isPending || totalWaiting === 0} onClick={() => pause.mutate({ paused: false, callNext: true })}>
                  <Play className="size-4 fill-current" />
                  {pause.isPending ? "Resuming…" : "Resume & call next"}
                </Button>
                <Button type="button" variant="outline" className="h-12 rounded-xl font-semibold" disabled={pause.isPending} onClick={() => pause.mutate({ paused: false })}>
                  Resume only
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-auto flex flex-col gap-2 border-t border-border/60 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
              <Button className="h-12 flex-1 gap-2 rounded-xl text-[15px] font-semibold shadow-brand" type="button" disabled={!doctorId || next.isPending || (totalWaiting === 0 && !serving)} onClick={() => next.mutate()}>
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
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <Button type="button" variant="outline" className="h-12 gap-2 rounded-xl font-medium" onClick={() => setDelayOpen(true)}>
                  <BellRing className="size-4 text-warning" />
                  Running late
                </Button>
                <Button type="button" variant="outline" className="h-12 gap-2 rounded-xl font-medium" disabled={!doctorId || pause.isPending} title="For rounds or a break: nobody is called in until you resume" onClick={() => setPauseOpen(true)}>
                  <Pause className="size-4" />
                  {serving ? "Finish & pause" : "Pause"}
                </Button>
              </div>
              {delayMinutes > 0 ? (
                <Button type="button" variant="ghost" className="h-12 rounded-xl font-medium" disabled={clearDelay.isPending} onClick={() => clearDelay.mutate()}>
                  Clear delay ({delayMinutes}m)
                </Button>
              ) : null}
            </div>
          )}
        </Card>

        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-1">
          {/* Today in numbers */}
          <Card className="grid grid-cols-2 gap-x-4 gap-y-5">
            <Fig label="Waiting" value={String(totalWaiting)} note={totalWaiting ? `~${estWait} min to clear` : "Lobby is clear"} />
            <Fig label="Seen today" value={String(doneToday)} note={delayMinutes ? `${delayMinutes} min behind` : "On time"} tone={delayMinutes ? "warn" : "good"} />
            <Fig label="Collected" value={`₹${money.collected.toLocaleString("en-IN")}`} note="Paid fees today" tone="good" />
            <Fig label="Fee pending" value={`₹${money.pending.toLocaleString("en-IN")}`} note={money.pending ? "From patients seen" : "Nothing due"} tone={money.pending ? "warn" : undefined} />
          </Card>

          {/* The line outside */}
          <Card className="flex min-h-[22rem] flex-col p-0 sm:p-0 xl:max-h-[calc(100dvh-20rem)]">
            <div className="flex items-start justify-between gap-2 px-5 pt-5">
              <div>
                <h2 className="text-[17px] font-semibold tracking-[-0.02em]">Waiting</h2>
                <p className="mt-0.5 text-[13px] text-muted-foreground">{totalWaiting === 0 ? "No one outside" : `${totalWaiting} outside · ${avgMinutes} min slot`}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-[11.5px] text-muted-foreground">
                <Clock className="size-3" />
                Live
              </span>
            </div>
            <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
              {queue.isPending ? (
                <ul className="space-y-1.5 px-2">
                  {[0, 1, 2, 3].map((row) => (
                    <li key={row} className="flex items-center gap-3 py-2">
                      <Skeleton className="size-11 rounded-xl" />
                      <div className="flex-1 space-y-1.5">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3 w-20" />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : queue.isError ? (
                <div className="flex flex-col items-center py-12 text-center">
                  <AlertTriangle className="size-6 text-warning" />
                  <p className="mt-2 text-sm font-semibold">Could not load the waiting list</p>
                  <Button type="button" variant="outline" className="mt-3 h-9 text-xs" onClick={() => void queryClient.invalidateQueries({ queryKey: ["queue"] })}>
                    Retry
                  </Button>
                </div>
              ) : waitingList.length === 0 ? (
                <div className="flex flex-col items-center px-4 py-14 text-center">
                  <span className="grid size-14 place-items-center rounded-3xl bg-success/10 text-success">
                    <Users className="size-6" />
                  </span>
                  <p className="mt-3 text-sm font-semibold">Lobby is clear</p>
                  <p className="mt-1 max-w-[16rem] text-[12.5px] text-muted-foreground">{doneToday > 0 ? `${doneToday} finished today.` : `Walk-ins and bookings for ${doctorName} show here.`}</p>
                </div>
              ) : (
                <ul className="space-y-1">
                  {waitingList.map((card, index) => (
                    <WaitingRow key={card.id} card={card} isNext={index === 0} onRemind={(row) => remind.mutate(row)} reminding={remind.isPending && remind.variables?.id === card.id} />
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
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
          <label className={labelClass}>
            Custom minutes
            <Input
              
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
      <PatientHistoryDrawer
        patientId={serving?.patientId ?? null}
        patientName={serving?.patientName}
        currentVisitId={serving?.id}
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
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

function Fig({ label, value, note, tone }: { label: string; value: string; note: string; tone?: "good" | "warn" }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-[26px] leading-tight font-semibold tracking-[-0.03em] tabular-nums">{value}</p>
      <p className={cn("mt-0.5 truncate text-[12px]", tone === "good" ? "text-success" : tone === "warn" ? "text-warning" : "text-muted-foreground")}>{note}</p>
    </div>
  );
}
