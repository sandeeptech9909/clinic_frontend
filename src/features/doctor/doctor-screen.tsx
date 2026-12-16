"use client";

import { usePreload } from "@/lib/use-preload";
import { ConsultSection, SectionAction } from "./consult-section";
import { Input, labelClass } from "@/components/ui/field";
import { bookingSourceLabel } from "@/lib/booking-source";
import dynamic from "next/dynamic";

import { canUse } from "@/lib/permissions";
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
import { updateAppointmentStatus } from "@/api/queue/queue.api";
import { setDoctorDuty } from "@/api/doctors/doctors.api";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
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
  Clock3,
  Download,
  History,
  Hourglass,
  MessageCircle,
  Pause,
  Pencil,
  Pill,
  Play,
  Plus,
  Printer,
  Timer,
  Users,
  Wallet,
  Check,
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
import { PatientBrief } from "./patient-brief";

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
  onRemind?: (card: QueueCard) => void;
  reminding: boolean;
}) {
  const status = turnStatus(card);
  const meta = [card.caseId, genderWord(card.gender), card.age != null ? `${card.age} y` : null].filter(Boolean).join(" · ");
  return (
    <li className={cn("flex items-center gap-2.5 rounded-xl px-2 py-2 transition-colors", isNext ? "bg-primary/[0.07] ring-1 ring-primary/20" : "hover:bg-muted/50")}>
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-[12px] font-semibold tabular-nums", isNext ? "bg-primary text-primary-foreground" : "bg-muted text-foreground/75")}>
        #{card.tokenNo}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[13px] font-medium text-foreground">
          <span className="truncate">{card.patientName}</span>
          {card.priority === "emergency" ? <span className="shrink-0 rounded bg-destructive/12 px-1 text-[10px] font-bold text-destructive">SOS</span> : null}
          {card.priority === "high" ? <span className="shrink-0 rounded bg-warning/15 px-1 text-[10px] font-bold text-warning">High</span> : null}
        </p>
        <p className="text-[11.5px] leading-4 text-muted-foreground">
          {meta || sourceLabel(card.source, card.online)}
          {status ? <span className={cn("ml-1 font-medium", status.tone)}>· {status.text}</span> : card.status === "booked" ? <span className="ml-1">· not here yet</span> : null}
          {card.paymentStatus === "pending" ? <span className="ml-1 font-medium text-warning">· ₹ due</span> : null}
        </p>
      </div>
      {onRemind && canRemind(card) ? (
        <Button
          type="button"
          size="sm"
          variant={isNext ? "default" : "outline"}
          className="h-7 shrink-0 gap-1 rounded-lg px-2 text-[11.5px]"
          loading={reminding}
          onClick={() => onRemind(card)}
          title={`Ask ${card.patientName} on WhatsApp to come in now`}
        >
          <BellRing className="size-3" />
          {isNext ? "Ask in" : "Remind"}
        </Button>
      ) : card.source !== "walkin" ? (
        // Walk-ins are the usual case; only a booking shows where it came from.
        <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium", sourceTone(card.source))}>{sourceLabel(card.source, card.online)}</span>
      ) : null}
    </li>
  );
}

/** A tool in the consultation: a small labelled button, ticked once done. */
function ToolButton({ icon: Icon, label, onClick, done }: { icon: typeof Activity; label: string; onClick: () => void; done?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium ring-1 transition-colors",
        done ? "bg-success/8 text-success ring-success/25 hover:bg-success/12" : "text-foreground/80 ring-border hover:bg-muted hover:text-foreground",
      )}
    >
      {done ? <CheckCircle2 className="size-3.5" /> : <Icon className="size-3.5" />}
      {label}
    </button>
  );
}

/** The pop-ups above, fetched while the page is idle so the first tap opens at once. */
const loadPopups = () =>
  Promise.all([
    import("@/components/queue/prescription-modal"),
    import("@/components/queue/vitals-modal"),
    import("@/components/queue/thermal-receipt-modal"),
  ]);

export function DoctorScreen() {
  usePreload(loadPopups);
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const clinic = session.data?.clinic;
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat = clinic?.dateFormat || "DD/MM/YYYY";
  const currencySymbol = "₹";
  const clinical = session.data?.role === "owner" || session.data?.role === "doctor";
  const canQueue = canUse(session.data, "queue");
  const showMoney = canUse(session.data, "collections") || canUse(session.data, "billing");
  const allowDigitalRx = clinical && clinic?.allowDigitalRx !== false;
  const locked = session.data?.role === "doctor" ? session.data.doctorId : null;
  // An owner who is also a doctor opens on their own queue first.
  const { doctorId, setDoctorId } = useSelectedDoctor(locked, session.data?.doctorId ?? doctors.data?.[0]?.id ?? "", timezone);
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
  const [confirmNoRx, setConfirmNoRx] = useState(false);
  // What "Finish without" does after the no-prescription check: call the next patient, or only finish.
  const [afterConfirm, setAfterConfirm] = useState<"next" | "finish">("next");
  const [rxFocusMedicine, setRxFocusMedicine] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);

  const serving = queue.data?.nowServing ?? null;
  const servingId = serving?.id;
  const waitingList = queue.data?.waiting ?? [];
  const nextPatient = waitingList.find(row => !row.isHold && row.slotState !== "early") ?? waitingList.find(row => !row.isHold) ?? null;
  const emergencies = waitingList.filter(row => row.priority === "emergency" && !row.isHold && row.status === "arrived");

  // Time in the room counts from when the doctor called them in, not from when this page opened.
  const servingStartedAt = serving?.startedAt ?? null;
  useEffect(() => {
    if (!servingId) {
      setElapsedSeconds(0);
      return;
    }
    const since = servingStartedAt ? new Date(servingStartedAt).getTime() : Date.now();
    const tick = () => setElapsedSeconds(Math.max(0, Math.floor((Date.now() - since) / 1000)));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [servingId, servingStartedAt]);

  // Off duty: the visit in the room can be finished, but nobody new is called in until the doctor goes on duty.
  const finishOnly = useMutation({
    mutationFn: (appointmentId: string) => updateAppointmentStatus(appointmentId, "done"),
    onSuccess: async () => {
      setError("");
      toast.success("Visit finished.");
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not finish the visit"),
  });
  const goOnAndCall = useMutation({
    mutationFn: async () => {
      await setDoctorDuty(doctorId, true);
      return callNext(doctorId);
    },
    onSuccess: async (result) => {
      setError("");
      toast.success(`On duty. ${calledText(result)}`);
      void invalidateDoctorRosterQueries(queryClient);
      await invalidateDeskQueries(queryClient);
    },
    onError: async (reason) => {
      setError(reason instanceof ApiError ? reason.message : "Could not call the next patient");
      await invalidateDoctorRosterQueries(queryClient);
    },
  });
  const next = useMutation({
    mutationFn: () => callNext(doctorId),
    onSuccess: async (result) => {
      setError("");
      toast.success(calledText(result));
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not move the queue"),
  });

  // Rounds or a break: the room stays empty and nobody is called until the doctor resumes.
  /** Moves the visit on: "finish" closes only the one in the room; "next" also calls the next patient. */
  function run(kind: "next" | "finish") {
    if (kind === "finish") {
      if (serving) finishOnly.mutate(serving.id);
    } else if (onDuty) next.mutate();
    else goOnAndCall.mutate();
  }
  function proceed(kind: "next" | "finish") {
    // Finishing a visit with no prescription is usually a slip: ask once before moving on.
    if (serving && allowDigitalRx && !serving.digitalRx) {
      setAfterConfirm(kind);
      setConfirmNoRx(true);
    } else run(kind);
  }
  const pause = useMutation({
    mutationFn: (input: { paused: boolean; finishCurrent?: boolean; callNext?: boolean; backInMinutes?: number | null }) =>
      pauseQueue(doctorId, {
        paused: input.paused,
        finishCurrent: input.finishCurrent,
        note: input.paused ? "Rounds" : null,
        backInMinutes: input.paused ? (input.backInMinutes ?? null) : undefined,
      }).then(async (result) => {
        const called = !input.paused && input.callNext ? await callNext(doctorId) : null;
        return { ...result, called };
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
      if (result.called) toast.success(calledText(result.called));
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not change the queue"),
  });

  const delay = useMutation({
    mutationFn: () => sendDelay(doctorId, minutes),
    onSuccess: async () => {
      setError("");
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not send the delay"),
  });

  const clearDelay = useMutation({
    mutationFn: () => sendDelay(doctorId, 0),
    onSuccess: async () => {
      setError("");
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not clear the delay"),
  });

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
  const doneToday = queue.data?.done.filter(card => card.status === "done").length ?? 0;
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
      if (fee <= 0 || card.status === "cancelled" || card.status === "no_show") continue;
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
    <Page className="xl:h-full xl:min-h-0 xl:overflow-hidden">
      {/* Whose desk, today's numbers, duty and profile. One row on a wide screen; on a phone the
          doctor and the actions share the top row and the numbers sit 2 × 2 under them. */}
      <Card className="flex shrink-0 flex-wrap items-center gap-2 p-2 sm:p-2">
        {locked ? null : (
        <div className="order-1 min-w-0 flex-1 max-[420px]:basis-full lg:w-72 lg:flex-none">
          {activeDoctors.length > 1 ? (
            // The picker is the identity here: one card with the doctor's name, not two.
            <DoctorSelect
              className="min-w-0"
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
            <div className="flex min-w-0 items-center gap-3 rounded-2xl px-2 py-1.5">
              {currentDoctor?.photoUrl ? (
                <img src={currentDoctor.photoUrl} alt="" className="size-11 shrink-0 rounded-xl object-cover ring-1 ring-border/70" />
              ) : (
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-[14px] font-semibold text-primary-foreground">
                  {doctorName
                    .replace(/^dr\.?\s*/i, "")
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((part) => part[0]?.toUpperCase() ?? "")
                    .join("")}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted-foreground">Doctor desk</p>
                <p className="truncate text-[15px] leading-tight font-semibold tracking-[-0.01em]">{doctorName}</p>
                <p className="truncate text-[11.5px] text-muted-foreground">
                  {[currentDoctor?.specialty, currentDoctor?.roomNumber ? `Room ${currentDoctor.roomNumber}` : null].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>
          )}
        </div>
        )}

        {/* Today in four numbers: one strip, hairlines between. */}
        <div className={cn("order-3 grid w-full min-w-0 gap-px overflow-hidden rounded-xl bg-border/60 ring-1 ring-border/60 lg:order-2 lg:w-auto lg:flex-1 [&>*]:bg-card", showMoney ? "grid-cols-2 min-[420px]:grid-cols-4" : "grid-cols-2")}>
          <Fig icon={Hourglass} tint="bg-chart-4/15 text-chart-4" label="Waiting" value={String(totalWaiting)} note={totalWaiting ? `~${estWait} min to clear` : "Lobby clear"} tone={totalWaiting ? "warn" : "good"} />
          <Fig icon={CheckCircle2} tint="bg-success/10 text-success" label="Seen today" value={String(doneToday)} note={delayMinutes ? `${delayMinutes} min behind` : "On time"} tone={delayMinutes ? "warn" : "good"} />
          {showMoney && <Fig icon={Wallet} tint="bg-primary/10 text-primary" label="Collected" value={`₹${money.collected.toLocaleString("en-IN")}`} note="Paid today" tone="good" />}
          {showMoney && <Fig icon={Clock3} tint="bg-chart-3/12 text-chart-3" label="Fee due" value={`₹${money.pending.toLocaleString("en-IN")}`} note={money.pending ? "From patients here" : "Nothing due"} tone={money.pending ? "warn" : undefined} />}
        </div>

        <div className="order-2 flex shrink-0 items-center gap-1.5 max-[420px]:w-full max-[420px]:justify-end lg:order-3">
          <span className="hidden items-center gap-1 rounded-lg bg-muted/60 px-2 py-1 text-[11.5px] font-medium text-muted-foreground 2xl:inline-flex" title="Average time per patient">
            <Timer className="size-3.5" />
            {avgMinutes} min
          </span>
          {session.data?.role === "owner" && currentDoctor ? (
            <DutySwitch doctorId={currentDoctor.id} onDuty={currentDoctor.onDuty} />
          ) : null}
          {canEditProfile && currentDoctor && !locked ? (
            <Link
              href={`/app/doctors/${currentDoctor.id}/edit`}
              title="Doctor profile"
              aria-label="Doctor profile"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-medium ring-1 ring-border hover:bg-muted sm:px-2.5"
            >
              <Pencil className="size-3.5" />
              <span className="hidden sm:inline">Profile</span>
            </Link>
          ) : null}
        </div>
      </Card>

      {emergencies.length > 0 && (
        <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <strong>Emergency waiting · #{emergencies[0]!.tokenNo}</strong>
          <span>{emergencies[0]!.patientName}</span>
          {emergencies.length > 1 && <span>+{emergencies.length - 1} more</span>}
        </div>
      )}
      {currentDoctor && !onDuty ? <OffDutyBanner doctorId={currentDoctor.id} self={!!locked} canManage={canEditProfile} waiting={totalWaiting} /> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 items-stretch gap-3 xl:grid-cols-[minmax(0,1fr)_21rem]">
        {/* The consultation: patient on top, details scroll, actions stay at the bottom */}
        <Card className="flex min-h-0 flex-col p-0 sm:p-0">
          {queue.isPending ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-12 w-60 rounded-xl" />
              <Skeleton className="h-28 rounded-2xl" />
            </div>
          ) : serving ? (
            <>
              <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border/60 px-4 py-3">
                <span className="grid h-11 min-w-11 shrink-0 place-items-center rounded-xl bg-primary px-2 text-[17px] font-semibold text-primary-foreground tabular-nums">#{serving.tokenNo}</span>
                <div className="min-w-[10rem] flex-1">
                  <p className="flex items-center gap-2 text-[16.5px] leading-tight font-semibold tracking-[-0.01em]">
                    <span className="truncate">{serving.patientName}</span>
                    {serving.priority === "emergency" ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-destructive/12 px-1.5 py-0.5 text-[11px] font-semibold text-destructive">
                        <AlertTriangle className="size-3" />
                        Emergency
                      </span>
                    ) : serving.priority === "high" ? (
                      <span className="shrink-0 rounded-md bg-warning/15 px-1.5 py-0.5 text-[11px] font-semibold text-warning">High priority</span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                    {[serving.caseId, genderWord(serving.gender), serving.age != null ? `${serving.age} y` : null, sourceLabel(serving.source, serving.online), waitedFor(serving)].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-1.5">
                <span
                  className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-semibold tabular-nums", isOvertime ? "bg-warning/12 text-warning" : "bg-muted text-foreground")}
                  title={`In the room for ${formattedTimer}. Your usual visit is ${avgMinutes} min.`}
                >
                  <Timer className="size-3.5" />
                  {formattedTimer}
                </span>
                {clinical && <ToolButton icon={History} label="Full history" onClick={() => setHistoryOpen(true)} />}
                <ToolButton icon={Printer} label="Print" onClick={() => setPrintOpen(true)} />
                </div>
              </div>

              {/* A column: the notes grow into the space left, so the panel has no empty gap at the bottom */}
              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-3 [&>*]:shrink-0">
                {/* Allergies and vitals side by side: both are quick checks before writing */}
                <div className={cn("grid items-stretch gap-3", clinical && "md:grid-cols-2")}>
                  {clinical && <MedicalAlert key={serving.patientId} patientId={serving.patientId} compact />}
                  <VitalsStrip vitals={serving.vitals} onOpen={() => setVitalsOpen(true)} />
                </div>
                {allowDigitalRx ? (
                  <RxBlock
                    card={serving}
                    onEdit={() => setPrescriptionOpen(true)}
                    onAddMedicine={() => {
                      setRxFocusMedicine(true);
                      setPrescriptionOpen(true);
                    }}
                  />
                ) : null}
                {clinical && <VisitNotes key={`notes-${serving.id}`} appointmentId={serving.id} patientId={serving.patientId} />}
                {clinical && <PatientBrief key={`brief-${serving.id}`} patientId={serving.patientId} visitId={serving.id} />}
                {canQueue && serving.paymentStatus === "pending" ? (
                  <PendingPayment key={serving.id} appointmentId={serving.id} fee={serving.consultationFee} advancePaidInr={serving.advancePaidInr} currencySymbol={currencySymbol} />
                ) : null}
                {clinical && <VideoCallButton key={`video-${serving.id}`} appointmentId={serving.id} patientId={serving.patientId} patientName={serving.patientName} />}
              </div>
            </>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              {nextPatient ? (
                // Read about the next patient before calling them in.
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 min-w-11 shrink-0 place-items-center rounded-xl bg-primary/10 px-2 text-[15px] font-semibold text-primary tabular-nums">#{nextPatient.tokenNo}</span>
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-muted-foreground">Room is free · next to call in</p>
                      <p className="flex items-center gap-2 text-[16.5px] font-semibold tracking-[-0.01em]">
                        <span className="truncate">{nextPatient.patientName}</span>
                        {nextPatient.priority === "emergency" ? <span className="shrink-0 rounded-md bg-destructive/12 px-1.5 py-0.5 text-[11px] font-semibold text-destructive">Emergency</span> : null}
                        {nextPatient.priority === "high" ? <span className="shrink-0 rounded-md bg-warning/15 px-1.5 py-0.5 text-[11px] font-semibold text-warning">High priority</span> : null}
                      </p>
                      <p className="text-[12.5px] text-muted-foreground">
                        {[nextPatient.caseId, genderWord(nextPatient.gender), nextPatient.age != null ? `${nextPatient.age} y` : null, sourceLabel(nextPatient.source, nextPatient.online)].filter(Boolean).join(" · ")}
                        {nextPatient.status === "arrived" ? <span className="font-medium text-success"> · at the clinic</span> : <span className="font-medium text-warning"> · not here yet</span>}
                        {nextPatient.slotState === "early" && nextPatient.timeSlot ? <span className="font-medium text-muted-foreground"> · due at {nextPatient.timeSlot.split("-")[0]!.trim()}</span> : null}
                        {nextPatient.slotState === "late" ? <span className="font-medium text-destructive"> · missed booked time</span> : null}
                      </p>
                    </div>
                  </div>
                  {!clinical && <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground">Call the patient when the doctor is ready. You can record vitals or print a slip during the visit.</p>}
                  {clinical && <MedicalAlert key={`next-${nextPatient.patientId}`} patientId={nextPatient.patientId} compact />}
                  {clinical && <PatientBrief key={`brief-next-${nextPatient.id}`} patientId={nextPatient.patientId} visitId={nextPatient.id} />}
                </div>
              ) : (
                <div className="flex h-full min-h-56 flex-col items-center justify-center text-center">
                  <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
                    <CheckCircle2 className="size-6" />
                  </span>
                  <p className="mt-3 text-[15px] font-semibold">Room is free</p>
                  <p className="mt-1 max-w-sm text-[12.5px] text-muted-foreground">
                    {doneToday > 0 ? `${doneToday} seen today. ` : "Nobody is waiting. "}New walk-ins and bookings show in the waiting list.
                  </p>
                  {canQueue && doctorId && <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Link className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground" href={`/app/walk-in?doctorId=${encodeURIComponent(doctorId)}`}>Add walk-in</Link>
                    <Link className="rounded-lg border border-border px-4 py-2.5 text-sm font-semibold" href="/app/appointments">Appointments</Link>
                  </div>}
                </div>
              )}
            </div>
          )}

          {paused ? (
            <div className="sticky bottom-0 z-20 flex shrink-0 flex-col gap-2 rounded-b-xl border-t border-warning/25 bg-[color-mix(in_oklab,var(--warning)_8%,var(--card))] px-4 py-3 sm:flex-row sm:items-center xl:static" role="status">
              <div className="flex min-w-0 flex-1 items-start gap-2">
                <Pause className="mt-0.5 size-4 shrink-0 text-warning" />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold">Queue paused since {pausedAt}</p>
                  <p className="text-[12px] text-muted-foreground">Nobody is called in until you resume.{totalWaiting > 0 ? ` ${totalWaiting} waiting keep their places.` : ""}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button type="button" className="h-10 flex-1 gap-1.5 rounded-xl font-semibold" disabled={!doctorId || !onDuty || pause.isPending || totalWaiting === 0} onClick={() => pause.mutate({ paused: false, callNext: true })}>
                  <Play className="size-3.5 fill-current" />
                  {pause.isPending ? "Resuming…" : "Resume & call next"}
                </Button>
                <Button type="button" variant="outline" className="h-10 rounded-xl font-medium" disabled={pause.isPending} onClick={() => pause.mutate({ paused: false })}>
                  Resume only
                </Button>
              </div>
            </div>
          ) : (
            <div className="sticky bottom-0 z-20 flex shrink-0 flex-col gap-2 rounded-b-xl border-t border-border/60 bg-card px-4 py-3 sm:flex-row sm:items-center xl:static">
              {!onDuty && clinical && serving && nextPatient ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 rounded-xl text-[13px] font-medium"
                  disabled={finishOnly.isPending}
                  onClick={() => proceed("finish")}
                >
                  <Check className="size-3.5" />
                  Finish visit
                </Button>
              ) : null}
              <Button
                className="h-11 w-full shrink-0 gap-2 rounded-xl text-[14px] font-semibold sm:h-10 sm:w-auto sm:flex-1"
                type="button"
                disabled={(!onDuty && !clinical && !serving) || !doctorId || next.isPending || goOnAndCall.isPending || finishOnly.isPending || (totalWaiting === 0 && !serving)}
                onClick={() => proceed(!onDuty && (!nextPatient || !clinical) ? "finish" : "next")}
              >
                {!onDuty && !clinical ? (serving ? "Finish visit" : "Doctor off duty") : !onDuty ? (
                  goOnAndCall.isPending ? (
                    "Calling…"
                  ) : nextPatient ? (
                    <>
                      <Play className="size-3.5 fill-current" />
                      <span className="truncate">Go on duty &amp; call #{nextPatient.tokenNo} {firstName(nextPatient.patientName)}</span>
                      <ArrowRight className="size-4 shrink-0" />
                    </>
                  ) : (
                    <>
                      <Check className="size-4" />
                      Finish visit
                    </>
                  )
                ) : next.isPending ? (
                  "Calling…"
                ) : (
                  <>
                    <Play className="size-3.5 fill-current" />
                    <span className="truncate">
                      {serving
                        ? nextPatient
                          ? `Finish & call #${nextPatient.tokenNo} ${firstName(nextPatient.patientName)}`
                          : "Finish visit"
                        : nextPatient
                          ? `Call in #${nextPatient.tokenNo} ${firstName(nextPatient.patientName)}`
                          : "Call next patient"}
                    </span>
                    <ArrowRight className="size-4 shrink-0" />
                  </>
                )}
              </Button>
              {/* Off duty nobody is called in, so a delay or a pause has nothing to say. */}
              {onDuty ? <div className="grid grid-cols-2 gap-2 sm:flex">
                <Button type="button" variant="outline" className="h-10 gap-1.5 rounded-xl text-[13px] font-medium" onClick={() => setDelayOpen(true)}>
                  <BellRing className="size-3.5 text-warning" />
                  Running late
                </Button>
                <Button type="button" variant="outline" className="h-10 gap-1.5 rounded-xl text-[13px] font-medium" disabled={!doctorId || pause.isPending} title="For rounds or a break: nobody is called in until you resume" onClick={() => setPauseOpen(true)}>
                  <Pause className="size-3.5" />
                  {serving ? "Finish & pause" : "Pause"}
                </Button>
              </div> : null}
              {delayMinutes > 0 ? (
                <Button type="button" variant="ghost" className="h-10 rounded-xl text-[13px] font-medium" disabled={clearDelay.isPending} onClick={() => clearDelay.mutate()}>
                  Back on time ({delayMinutes} min)
                </Button>
              ) : null}
            </div>
          )}
        </Card>

        {/* The line outside */}
        <Card className="flex min-h-[18rem] flex-col p-0 sm:p-0 xl:min-h-0">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
            <div>
              <h2 className="text-[14.5px] font-semibold tracking-[-0.01em]">Waiting</h2>
              <p className="text-[12px] text-muted-foreground">{totalWaiting === 0 ? "No one outside" : `${totalWaiting} waiting · ${avgMinutes} min average`}</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success">
              <span className="size-1.5 animate-pulse rounded-full bg-success" />
              Live
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {queue.isPending ? (
              <ul className="space-y-1.5 p-1">
                {[0, 1, 2, 3].map((row) => (
                  <li key={row} className="flex items-center gap-2.5 py-1.5">
                    <Skeleton className="size-9 rounded-lg" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3.5 w-32" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </li>
                ))}
              </ul>
            ) : queue.isError ? (
              <div className="flex flex-col items-center py-10 text-center">
                <AlertTriangle className="size-5 text-warning" />
                <p className="mt-2 text-[13px] font-semibold">Could not load the waiting list</p>
                <Button type="button" variant="outline" className="mt-3 h-8 text-xs" onClick={() => void queryClient.invalidateQueries({ queryKey: ["queue"] })}>
                  Retry
                </Button>
              </div>
            ) : waitingList.length === 0 ? (
              <div className="flex h-full min-h-40 flex-col items-center justify-center px-4 text-center">
                <span className="grid size-11 place-items-center rounded-2xl bg-success/10 text-success">
                  <Users className="size-5" />
                </span>
                <p className="mt-2.5 text-[13px] font-semibold">Lobby is clear</p>
                <p className="mt-0.5 max-w-[15rem] text-[12px] text-muted-foreground">{doneToday > 0 ? `${doneToday} finished today.` : `Walk-ins and bookings for ${doctorName} show here.`}</p>
              </div>
            ) : (
              <ul className="space-y-1">
                {waitingList.map((card, index) => (
                  <WaitingRow key={card.id} card={card} isNext={index === 0} onRemind={canQueue ? (row) => remind.mutate(row) : undefined} reminding={remind.isPending && remind.variables?.id === card.id} />
                ))}
              </ul>
            )}
          </div>
        </Card>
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
          <p className="text-[12px] text-muted-foreground">
            {(() => {
              const away = waitingList.filter((card) => card.status === "booked" && card.hasWhatsApp !== false).length;
              return away === 0 ? "Nobody is away from the clinic, so no WhatsApp goes out." : `${away} ${away === 1 ? "patient" : "patients"} not at the clinic yet will be told.`;
            })()}{" "}
            When you resume, the next few are asked to come in.
          </p>
        </div>
      </Modal>

      <Modal
        open={delayOpen}
        title="Running late"
        description="Waiting patients who are not at the clinic yet get a WhatsApp, so they come later."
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
            <p className="text-[13px] font-semibold text-foreground">About how late?</p>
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
                  {preset} min
                </button>
              ))}
            </div>
          </div>
          <label className={labelClass}>
            Other (minutes)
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
              {delay.isPending ? "Sending…" : `Tell them: ${minutes} min late`}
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
        card={allowDigitalRx && prescriptionOpen && serving ? { ...serving, doctorId: serving.doctorId || doctorId } : null}
        focusMedicine={rxFocusMedicine}
        onClose={() => {
          setPrescriptionOpen(false);
          setRxFocusMedicine(false);
        }}
      />
      <Modal
        open={confirmNoRx && Boolean(serving)}
        onClose={() => setConfirmNoRx(false)}
        title="No prescription yet"
        description={serving ? `${serving.patientName} (#${serving.tokenNo}) has no prescription, so none goes to the patient on WhatsApp.` : undefined}
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                setConfirmNoRx(false);
                run(afterConfirm);
              }}
            >
              Finish without
            </Button>
            <Button
              type="button"
              className="rounded-xl"
              onClick={() => {
                setConfirmNoRx(false);
                setPrescriptionOpen(true);
              }}
            >
              Write prescription
            </Button>
          </div>
        }
      >
        <p className="text-[13px] text-muted-foreground">Write it now, or finish this visit and call the next patient.</p>
      </Modal>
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

function Fig({
  icon: Icon,
  tint,
  label,
  value,
  note,
  tone,
}: {
  icon: typeof Activity;
  tint: string;
  label: string;
  value: string;
  note: string;
  tone?: "good" | "warn";
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5 px-2.5 py-2 sm:px-3">
      <span className={cn("hidden size-8 shrink-0 place-items-center rounded-lg sm:grid", tint)}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[11px] text-muted-foreground">{label}</p>
        <p className="truncate text-[15px] leading-tight font-semibold tracking-[-0.01em] tabular-nums sm:text-[17px]">{value}</p>
        <p className={cn("hidden truncate text-[10.5px] sm:block", tone === "good" ? "text-success" : tone === "warn" ? "text-warning" : "text-muted-foreground")}>{note}</p>
      </div>
    </div>
  );
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** Today's vitals as small tiles; a reading outside the usual adult range is tinted. */
function VitalsStrip({ vitals, onOpen }: { vitals: QueueCard["vitals"]; onOpen: () => void }) {
  const tiles = vitals
    ? [
        vitals.bpSystolic ? { label: "BP", value: `${vitals.bpSystolic}/${vitals.bpDiastolic || "—"}`, odd: vitals.bpSystolic > 140 || vitals.bpSystolic < 90 || (vitals.bpDiastolic ?? 80) > 90 || (vitals.bpDiastolic ?? 80) < 60 } : null,
        vitals.pulse ? { label: "Pulse", value: String(vitals.pulse), odd: vitals.pulse > 100 || vitals.pulse < 60 } : null,
        vitals.spo2 ? { label: "SpO₂", value: `${vitals.spo2}%`, odd: vitals.spo2 < 95 } : null,
        vitals.temperatureF ? { label: "Temp", value: `${vitals.temperatureF}°F`, odd: vitals.temperatureF > 99.5 || vitals.temperatureF < 97 } : null,
        vitals.weightKg ? { label: "Weight", value: `${vitals.weightKg} kg`, odd: false } : null,
      ].filter((tile): tile is { label: string; value: string; odd: boolean } => Boolean(tile))
    : [];
  // Not taken yet: the same three tiles with a dash, so the card matches the allergies card beside it.
  const shown = tiles.length ? tiles : ["BP", "Pulse", "SpO₂"].map((label) => ({ label, value: "—", odd: false }));
  return (
    <ConsultSection
      icon={Activity}
      title="Vitals today"
      hint={tiles.length ? (tiles.some((tile) => tile.odd) ? "Orange is out of range" : null) : "Not taken yet"}
      action={<SectionAction icon={tiles.length ? Pencil : Plus} label={tiles.length ? "Change" : "Add vitals"} onClick={onOpen} />}
      className="h-full"
      bodyClassName="grid grid-cols-3 gap-2"
    >
      {shown.length
        ? shown.map((tile) => (
            <span key={tile.label} className={cn("min-w-0 rounded-xl px-3 py-2 ring-1", tile.odd ? "bg-warning/[0.07] ring-warning/40" : "bg-muted/40 ring-border/50")}>
              <span className="block text-[11.5px] text-muted-foreground">{tile.label}</span>
              <span className={cn("block truncate text-[15px] leading-tight font-semibold tabular-nums", tile.odd ? "text-warning" : "text-foreground")}>{tile.value}</span>
            </span>
          ))
        : null}
    </ConsultSection>
  );
}

function genderWord(gender?: string | null) {
  return gender ? gender[0]!.toUpperCase() + gender.slice(1) : null;
}

/** How long they sat outside before coming in, from the times on the visit. */
function waitedFor(card: QueueCard) {
  if (!card.arrivedAt || !card.startedAt) return null;
  const minutes = Math.round((new Date(card.startedAt).getTime() - new Date(card.arrivedAt).getTime()) / 60_000);
  return minutes >= 1 ? `waited ${minutes} min` : null;
}

const TIMING_WORD: Record<string, string> = {
  after_food: "after food",
  before_food: "before food",
  empty_stomach: "empty stomach",
  bedtime: "at bedtime",
  with_food: "with food",
};

/** The prescription, the main thing written in a visit: the medicines as a list, or one clear button. */
function RxBlock({ card, onEdit, onAddMedicine }: { card: QueueCard; onEdit: () => void; onAddMedicine: () => void }) {
  const rx = card.digitalRx;
  if (!rx) {
    return (
      <ConsultSection icon={Pill} title="Prescription">
        <button
          type="button"
          onClick={onEdit}
          className="flex w-full items-center gap-3 rounded-xl bg-primary/[0.06] px-3.5 py-3 text-left ring-1 ring-primary/25 transition-colors hover:bg-primary/[0.1]"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Plus className="size-4.5" />
          </span>
          <span className="min-w-0">
            <span className="block text-[14.5px] font-semibold text-foreground">Write the prescription</span>
            <span className="block text-[12.5px] text-muted-foreground">Sent to the patient on WhatsApp with the bill when you finish.</span>
          </span>
        </button>
      </ConsultSection>
    );
  }
  const medicines = rx.medicines.filter((m) => m.medicineName.trim());
  return (
    <ConsultSection
      icon={Pill}
      title="Prescription"
      hint={rx.diagnosis ? rx.diagnosis : `${medicines.length} ${medicines.length === 1 ? "medicine" : "medicines"}`}
      bodyClassName="px-0 pb-0"
      action={
        <>
          <SectionAction icon={Pencil} label="Edit" onClick={onEdit} />
          <SectionAction icon={Download} label="PDF" onClick={() => void openPrescriptionPdf(card.id).catch(() => toast.error("Could not open the prescription PDF."))} />
        </>
      }
    >
      {medicines.length ? (
        <ol className="divide-y divide-border/50 border-t border-border/60">
          {medicines.map((m, index) => (
            <li key={`${m.medicineName}-${index}`} className="flex items-baseline gap-2.5 px-3.5 py-2">
              <span className="w-4 shrink-0 text-[12px] text-muted-foreground tabular-nums">{index + 1}</span>
              <span className="min-w-0">
                <span className="text-[13.5px] font-medium text-foreground">{m.medicineName}</span>
                <span className="text-[12.5px] text-muted-foreground">
                  {[m.dosage, m.pattern, m.timing ? TIMING_WORD[m.timing] : null, m.duration || (m.days ? `${m.days} days` : null)].filter(Boolean).length
                    ? ` · ${[m.dosage, m.pattern, m.timing ? TIMING_WORD[m.timing] : null, m.duration || (m.days ? `${m.days} days` : null)].filter(Boolean).join(" · ")}`
                    : ""}
                </span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="border-t border-border/60 px-3.5 py-2.5 text-[13px] text-muted-foreground">{rx.advice || "No medicines added."}</p>
      )}
      <button type="button" onClick={onAddMedicine} className="flex w-full items-center gap-1.5 rounded-b-2xl border-t border-border/60 px-3.5 py-2.5 text-[12.5px] font-semibold text-primary hover:bg-primary/[0.04]">
        <Plus className="size-3.5" />
        Add medicine
      </button>
    </ConsultSection>
  );
}

/**
 * Off duty closes new bookings on WhatsApp and the QR page; it does not stop the queue already here.
 * Says both plainly, with the way back on duty and the way to stop calling patients.
 */
function OffDutyBanner({ doctorId, self, waiting, canManage }: { canManage: boolean; doctorId: string; self: boolean; waiting: number }) {
  const queryClient = useQueryClient();
  const goOn = useMutation({
    mutationFn: () => setDoctorDuty(doctorId, true),
    onSuccess: async () => {
      toast.success("On duty. Patients can book on WhatsApp and the QR page again.");
      await invalidateDoctorRosterQueries(queryClient);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not go on duty"),
  });
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl bg-warning/10 px-3.5 py-2 ring-1 ring-warning/25">
      <p className="min-w-0 flex-1 text-[12.5px] text-foreground">
        <span className="font-semibold text-warning">{self ? "You are off duty." : "This doctor is off duty."}</span> New bookings on WhatsApp and the QR page are closed.
        {" "}Nobody new is called in{waiting > 0 ? `: the ${waiting} waiting keep their places` : ""}.
      </p>
      {canManage && <Button type="button" size="sm" className="h-8 rounded-lg" loading={goOn.isPending} onClick={() => goOn.mutate()}>
        Go on duty
      </Button>}
    </div>
  );
}

/** What "Next" did: who came in, or why nobody did (the next booked patient is due later). */
function calledText(result: { called?: { tokenNo: number; patientName: string } | null; nextAt?: string | null }) {
  if (result.called) return `#${result.called.tokenNo} ${result.called.patientName} is called in.`;
  if (result.nextAt) return `Nobody is due yet. Next appointment at ${result.nextAt.split("-")[0]!.trim()}.`;
  return "Nobody is waiting.";
}
