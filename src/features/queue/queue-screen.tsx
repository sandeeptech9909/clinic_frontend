"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { useSelectedDoctor } from "@/api/desk/desk";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { doctorsQuery, type Doctor } from "@/api/doctors/doctors.api";
import { useRevealedPhone } from "@/api/patients/phone";
import {
  applyVisit,
  finishAppointmentWithFollowUp,
  handoffAppointment,
  queueQuery,
  rescheduleAppointment,
  updateAppointmentHold,
  updateAppointmentPriority,
  updateAppointmentStatus,
  type ApptPriority,
  type Queue,
  type QueueCard,
  type VisitStatus,
} from "@/api/queue/queue.api";
import { ErrorText, Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { ThermalReceiptModal } from "@/components/queue/thermal-receipt-modal";
import { VitalsModal } from "@/components/queue/vitals-modal";
import { PaymentModal } from "@/components/queue/payment-modal";
import { PrescriptionModal } from "@/components/queue/prescription-modal";
import { addDays, getClinicToday } from "@/lib/dates";
import { landingUrl } from "@/lib/apps";
import { WalkInModal } from "./walk-in-modal";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Filter,
  GripVertical,
  Lock,
  MessageCircle,
  Pause,
  Phone,
  Pill,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Sparkles,
  Stethoscope,
  Tv,
  UserX,
  Workflow,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

type Lane = "waiting" | "serving" | "done";
type DropLane = "waiting" | "serving" | "done";

type DragState = {
  cardId: string;
  x: number;
  y: number;
  over: DropLane | null;
};

type QueueFilter = "all" | "waiting" | "emergency" | "hold" | "whatsapp" | "walkin";

export function QueueScreen() {
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const queryClient = useQueryClient();

  const lockedDoctor = session.data?.role === "doctor" ? session.data.doctorId : null;
  const clinicTimezone = session.data?.clinic?.timezone || "Asia/Kolkata";
  const { doctorId: selected, date, setDoctorId, setDate } = useSelectedDoctor(
    lockedDoctor,
    doctors.data?.[0]?.id ?? "",
    clinicTimezone,
  );

  const [walkInOpen, setWalkInOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [finishModalCard, setFinishModalCard] = useState<QueueCard | null>(null);
  const [handoffModalCard, setHandoffModalCard] = useState<QueueCard | null>(null);
  const [printModalCard, setPrintModalCard] = useState<QueueCard | null>(null);
  const [vitalsModalCard, setVitalsModalCard] = useState<QueueCard | null>(null);
  const [paymentModalCard, setPaymentModalCard] = useState<QueueCard | null>(null);
  const [prescriptionModalCard, setPrescriptionModalCard] = useState<QueueCard | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [boardError, setBoardError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<QueueFilter>("all");

  const queue = useQuery(queueQuery(selected, date));
  const waiting = queue.data?.waiting ?? [];
  const serving = queue.data?.nowServing ? [queue.data.nowServing] : [];
  const done = queue.data?.done ?? [];
  const cards = [...waiting, ...serving, ...done];

  const cardsRef = useRef(cards);
  cardsRef.current = cards;

  const desk = session.data?.role !== "doctor";
  const clinic = session.data?.clinic;
  const clinicSlug = clinic?.slug || "clinic";
  const country = clinic?.country || "IN";
  const currencySymbol = clinic?.currencySymbol || (clinic?.currency === "USD" ? "$" : "₹");
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat = clinic?.dateFormat || "DD/MM/YYYY";
  const today = getClinicToday(timezone);

  // Overnight desk-date roll is handled in useSelectedDoctor — past dates stay selectable here.

  // Filter cards by search query & filterType
  const queryLower = searchQuery.toLowerCase().trim();
  const matches = (card: QueueCard) => {
    const textMatch =
      !queryLower ||
      card.patientName.toLowerCase().includes(queryLower) ||
      String(card.tokenNo).includes(queryLower) ||
      (card.phoneMasked ? card.phoneMasked.includes(queryLower) : false);
    if (!textMatch) return false;

    if (filterType === "waiting") return card.status === "booked" || card.status === "arrived";
    if (filterType === "emergency") return card.priority === "emergency" || card.priority === "high";
    if (filterType === "hold") return Boolean(card.isHold);
    if (filterType === "whatsapp") return card.source === "whatsapp";
    if (filterType === "walkin") return card.source !== "whatsapp";
    return true;
  };

  const filteredWaiting = waiting.filter(matches);
  const filteredServing = serving.filter(matches);
  const filteredDone = done.filter(matches);

  const drop = useMutation({
    mutationFn: async ({ card, lane }: { card: QueueCard; lane: DropLane }) => {
      if (lane === "done") {
        await updateAppointmentStatus(card.id, "done");
        return;
      }
      if (lane === "waiting") {
        await updateAppointmentStatus(card.id, "arrived");
        return;
      }
      if (card.status === "booked") await updateAppointmentStatus(card.id, "arrived");
      playCallingChime();
      await updateAppointmentStatus(card.id, "in_consultation");
    },
    onMutate: async ({ card, lane }) => {
      const previous = await snapshotQueue(queryClient);
      const targetStatus: VisitStatus =
        lane === "done" ? "done" : lane === "waiting" ? "arrived" : "in_consultation";
      writeVisit(queryClient, card.id, targetStatus);
      return { previous };
    },
    onSuccess: () => setBoardError(""),
    onError: (reason, _variables, context) => {
      restoreQueue(queryClient, context?.previous);
      setBoardError(messageOf(reason));
    },
    onSettled: async () => {
      await invalidateDeskQueries(queryClient);
    },
  });

  const dropRef = useRef(drop.mutate);
  dropRef.current = drop.mutate;

  useEffect(() => {
    if (!drag) return;
    const cardId = drag.cardId;
    function move(event: PointerEvent) {
      const card = cardsRef.current.find((item) => item.id === cardId);
      const over = card ? acceptDrop(card, laneFromPoint(event.clientX, event.clientY)) : null;
      setDrag((current) =>
        current && current.cardId === cardId
          ? { ...current, x: event.clientX, y: event.clientY, over }
          : current,
      );
    }
    function up(event: PointerEvent) {
      const card = cardsRef.current.find((item) => item.id === cardId);
      const over = card ? acceptDrop(card, laneFromPoint(event.clientX, event.clientY)) : null;
      setDrag(null);
      if (card && over) dropRef.current({ card, lane: over });
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [drag]);

  const dragged = cards.find((card) => card.id === drag?.cardId) ?? null;
  const detail = cards.find((card) => card.id === detailId) ?? null;

  const publicTvUrl = selected ? `${landingUrl()}/q/${clinicSlug}/${selected}` : null;
  const smartTvUrl =
    clinic?.allowTvDisplay && selected ? `${landingUrl()}/tv/${clinicSlug}/${selected}` : null;
  const allowDigitalRx = clinic?.allowDigitalRx !== false;
  return (
    <Page className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden lg:overflow-hidden">
      <h1 className="sr-only">Queue</h1>

      <ListToolbar
        className="shrink-0 rounded-xl border border-border bg-card p-2 sm:p-2.5"
        search={searchQuery}
        onSearch={setSearchQuery}
        placeholder="Search patient, token or phone"
        filterTitle="Filter queue"
        activeCount={filterType !== "all" ? 1 : 0}
        onReset={() => setFilterType("all")}
        quick={
          <>
            <div className="flex min-w-0 items-center gap-1.5 rounded-xl border border-border/70 bg-card px-2.5 py-1 text-xs font-semibold shadow-2xs">
              <Stethoscope className="size-3.5 shrink-0 text-teal-600" />
              <select
                className="min-w-0 max-w-40 cursor-pointer truncate bg-transparent pr-1 text-xs font-bold text-foreground outline-none sm:max-w-none"
                value={selected}
                disabled={Boolean(lockedDoctor)}
                onChange={(event) => setDoctorId(event.target.value)}
                aria-label="Select doctor"
              >
                {(doctors.data ?? []).map((doctor) => (
                  <option key={doctor.id} value={doctor.id}>
                    {doctor.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl border border-border/70 bg-card px-2.5 py-1 text-xs font-semibold shadow-2xs">
              <Calendar className="size-3.5 shrink-0 text-muted-foreground" />
              <input
                className="cursor-pointer bg-transparent text-xs font-bold text-foreground outline-none"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                aria-label="Select date"
              />
            </div>

            {date !== today && (
              <button
                type="button"
                onClick={() => setDate(today)}
                className="flex items-center gap-1 rounded-xl border border-border/70 bg-card px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <RotateCcw className="size-3" />
                <span>Today</span>
              </button>
            )}
          </>
        }
        filters={
          <div className="flex items-center gap-1.5 rounded-xl border border-border/70 bg-card px-2.5 py-1 text-xs font-semibold shadow-2xs">
            <Filter className="size-3 shrink-0 text-muted-foreground" />
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as QueueFilter)}
              className="cursor-pointer bg-transparent pr-1 text-xs font-bold text-foreground outline-none"
              aria-label="Filter queue"
            >
              <option value="all">All ({cards.length})</option>
              <option value="waiting">Waiting ({waiting.length})</option>
              <option value="emergency">Emergency ({cards.filter((c) => c.priority === "emergency").length})</option>
              <option value="hold">On hold ({cards.filter((c) => c.isHold).length})</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="walkin">Walk-in</option>
            </select>
          </div>
        }
        secondary={
          <>
            {smartTvUrl && (
              <a
                href={smartTvUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 px-2.5 py-1.5 text-xs font-bold text-teal-800 shadow-2xs transition-colors hover:bg-teal-500/20 dark:text-teal-300"
              >
                <Tv className="size-3.5 text-teal-600 dark:text-teal-400" />
                <span>Waiting-room TV</span>
                <ExternalLink className="size-3 text-teal-600/70" />
              </a>
            )}
            {publicTvUrl && (
              <a
                href={publicTvUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-border/80 bg-card px-2.5 py-1.5 text-xs font-semibold text-muted-foreground shadow-2xs transition-colors hover:bg-muted/80 hover:text-foreground"
              >
                <span>Patient tracker</span>
                <ExternalLink className="size-3 text-muted-foreground" />
              </a>
            )}
          </>
        }
        primary={
          desk ? (
            <Button
              className="h-10 shrink-0 gap-1.5 px-4 text-sm font-semibold"
              type="button"
              aria-label="Add walk-in patient"
              onClick={() => setWalkInOpen(true)}
            >
              <Plus className="size-4 sm:size-3.5" />
              <span className="hidden sm:inline">Walk-in Patient</span>
            </Button>
          ) : null
        }
      />

      {queue.isError ? <ErrorText>{messageOf(queue.error)}</ErrorText> : null}
      {boardError ? <ErrorText>{boardError}</ErrorText> : null}

      {/* 4. Three Kanban Columns (Waiting, In Consultation, Completed) */}
      {queue.isPending ? (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-3">
          {[0, 1, 2].map((col) => (
            <div key={col} className="flex flex-col gap-2.5 rounded-2xl border border-border/80 bg-muted/15 p-3">
              <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="size-6 rounded-full" />
              </div>
              {[0, 1, 2].map((card) => (
                <div key={card} className="space-y-2 rounded-xl border border-border/70 bg-card p-3">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-6 w-12 rounded-lg" />
                    <Skeleton className="h-4 w-16" />
                  </div>
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-24" />
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid shrink-0 gap-3 lg:min-h-0 lg:flex-1 lg:shrink lg:grid-cols-3 items-stretch">
          {/* Waiting Column */}
          <Column
            title="Waiting"
            subtitle="Checked in"
            badgeColor="bg-amber-500/10 text-amber-800 dark:text-amber-400 border-amber-500/25"
            topBorder="border-t-4 border-t-amber-500"
            lane="waiting"
            cards={filteredWaiting}
            drag={drag}
            onDragStart={setDrag}
            onOpen={setDetailId}
            onPrint={setPrintModalCard}
          />

          {/* Active Consultation Column */}
          <Column
            title="Now"
            subtitle="In consultation"
            badgeColor="bg-teal-500/15 text-teal-800 dark:text-teal-300 border-teal-500/30"
            topBorder="border-t-4 border-t-teal-600"
            lane="serving"
            isServingLane
            cards={filteredServing}
            drag={drag}
            onDragStart={setDrag}
            onOpen={setDetailId}
            onPrint={setPrintModalCard}
          />

          {/* Completed Column */}
          <Column
            title="Done"
            subtitle="Finished today"
            badgeColor="bg-emerald-500/10 text-emerald-800 dark:text-emerald-400 border-emerald-500/25"
            topBorder="border-t-4 border-t-emerald-600"
            lane="done"
            cards={filteredDone}
            drag={drag}
            onDragStart={setDrag}
            onOpen={setDetailId}
            onPrint={setPrintModalCard}
          />
        </div>
      )}

      {dragged && drag ? <DragGhost card={dragged} x={drag.x} y={drag.y} /> : null}
      <WalkInModal
        open={walkInOpen}
        doctors={doctors.data ?? []}
        defaultDoctorId={selected}
        onClose={() => setWalkInOpen(false)}
        onCreated={(c) => {
          // Receipt only after the walk-in is saved (UPI/card already confirmed in the form).
          setPrintModalCard(c);
        }}
      />
      <CardModal
        card={detail}
        canReschedule={desk}
        onClose={() => setDetailId(null)}
        onOpenHandoff={(c) => {
          setDetailId(null);
          setHandoffModalCard(c);
        }}
        onOpenFinish={(c) => {
          setDetailId(null);
          setFinishModalCard(c);
        }}
        onOpenVitals={(c) => {
          setDetailId(null);
          setVitalsModalCard(c);
        }}
        onOpenPayment={(c) => {
          setDetailId(null);
          setPaymentModalCard(c);
        }}
        onOpenPrescription={
          allowDigitalRx
            ? (c) => {
                setDetailId(null);
                setPrescriptionModalCard(c);
              }
            : undefined
        }
        onOpenPrint={(c) => {
          setDetailId(null);
          setPrintModalCard(c);
        }}
      />
      {finishModalCard && (
        <FinishFollowUpModal
          card={finishModalCard}
          onClose={() => setFinishModalCard(null)}
        />
      )}
      {handoffModalCard && (
        <HandoffModal
          card={handoffModalCard}
          doctors={(doctors.data ?? []).filter((d) => d.id !== selected)}
          onClose={() => setHandoffModalCard(null)}
        />
      )}
      {printModalCard && (
        <ThermalReceiptModal
          card={printModalCard}
          doctorName={(doctors.data ?? []).find((d) => d.id === selected)?.name}
          clinicName={clinic?.name}
          clinicSlug={clinicSlug}
          currencySymbol={currencySymbol}
          dateFormat={dateFormat}
          timezone={timezone}
          onClose={() => setPrintModalCard(null)}
        />
      )}
      {vitalsModalCard && (
        <VitalsModal
          card={vitalsModalCard}
          onClose={() => setVitalsModalCard(null)}
        />
      )}
      {paymentModalCard && (
        <PaymentModal
          card={paymentModalCard}
          currencySymbol={currencySymbol}
          country={country}
          plan={clinic?.plan}
          allowDeskUpi={clinic?.allowDeskUpi}
          allowDeskCard={clinic?.allowDeskCard}
          clinicId={clinic?.id || ""}
          clinicName={clinic?.name || "Clinic"}
          deskUpiVpa={clinic?.deskUpiVpa}
          onClose={() => setPaymentModalCard(null)}
        />
      )}
      {prescriptionModalCard && (
        <PrescriptionModal
          card={prescriptionModalCard}
          onClose={() => setPrescriptionModalCard(null)}
        />
      )}
    </Page>
  );
}

function playCallingChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.32);
  } catch {}
}

function Column({
  title,
  subtitle,
  badgeColor,
  topBorder,
  lane,
  isServingLane,
  cards,
  drag,
  onDragStart,
  onOpen,
  onPrint,
}: {
  title: string;
  subtitle?: string;
  badgeColor: string;
  topBorder: string;
  lane: Lane;
  isServingLane?: boolean;
  cards: QueueCard[];
  drag: DragState | null;
  onDragStart: (drag: DragState) => void;
  onOpen: (id: string) => void;
  onPrint?: (card: QueueCard) => void;
}) {
  const hot = drag?.over === lane;

  return (
    <section
      data-lane={lane}
      className={cn(
        "flex min-h-60 max-h-[60dvh] flex-col gap-2 rounded-2xl border bg-card p-2.5 select-none lg:h-full lg:min-h-0 lg:max-h-none lg:flex-1",
        topBorder,
        isServingLane
          ? "border-teal-500/40 bg-linear-to-b from-teal-500/5 via-card to-card"
          : "border-border/80",
        hot && "ring-2 ring-primary border-primary bg-primary/10 scale-[1.008] shadow-md",
      )}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between px-1 py-0.5 border-b border-border/50 pb-2 shrink-0">
        <div className="flex items-center gap-2">
          {isServingLane ? (
            <span className="relative flex size-2.5">
              <span className="pulse-ring-active absolute inline-flex h-full w-full rounded-full bg-teal-500" />
              <span className="relative inline-flex size-2.5 rounded-full bg-teal-600" />
            </span>
          ) : (
            <span className="size-2 rounded-full bg-muted-foreground/40" />
          )}
          <div>
            <h2 className="font-display text-sm font-bold tracking-tight text-foreground">
              {title}
            </h2>
            {subtitle && <p className="text-[10px] text-muted-foreground">{subtitle}</p>}
          </div>
        </div>

        <span className={cn("rounded-md border px-2 py-0.5 font-display text-xs font-bold tabular-nums", badgeColor)}>
          {cards.length}
        </span>
      </div>

      {/* Empty Lane State or Cards List */}
      {cards.length === 0 ? (
        <div className="flex flex-1 min-h-0 flex-col items-center justify-center p-6 text-center rounded-xl border border-dashed border-border/60 bg-muted/20">
          <p className="text-xs font-medium text-muted-foreground">
            {drag && hot ? "Drop patient card here" : "No patients in this lane"}
          </p>
        </div>
      ) : (
        <div className="flex flex-1 min-h-0 flex-col gap-2 overflow-y-auto pr-1">
          {cards.map((card) => (
            <ModernQueueCard
              key={card.id}
              card={card}
              isServing={isServingLane}
              isDragging={drag?.cardId === card.id}
              onDragStart={onDragStart}
              onOpen={() => onOpen(card.id)}
              onPrint={onPrint}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function ModernQueueCard({
  card,
  isServing,
  isDragging,
  onDragStart,
  onOpen,
  onPrint,
}: {
  card: QueueCard;
  isServing?: boolean;
  isDragging?: boolean;
  onDragStart: (drag: DragState) => void;
  onOpen: () => void;
  onPrint?: (card: QueueCard) => void;
}) {
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
  const dragTriggered = useRef(false);
  const session = useQuery(sessionQuery);
  const currencySymbol = session.data?.clinic?.currencySymbol || (session.data?.clinic?.currency === "USD" ? "$" : "₹");

  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={`Open token ${card.tokenNo} details for ${card.patientName}`}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onOpen();
        }
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
        pointerDownPos.current = { x: event.clientX, y: event.clientY };
        dragTriggered.current = false;
      }}
      onPointerMove={(event) => {
        if (!pointerDownPos.current || dragTriggered.current) return;
        const dx = Math.abs(event.clientX - pointerDownPos.current.x);
        const dy = Math.abs(event.clientY - pointerDownPos.current.y);
        if (event.pointerType === "touch" && dy > dx && dy > 4) {
          pointerDownPos.current = null;
          return;
        }
        if (dx > 4 || dy > 4) {
          dragTriggered.current = true;
          onDragStart({ cardId: card.id, x: event.clientX, y: event.clientY, over: null });
        }
      }}
      onPointerUp={() => {
        if (!dragTriggered.current && pointerDownPos.current) {
          onOpen();
        }
        pointerDownPos.current = null;
        dragTriggered.current = false;
      }}
      onPointerCancel={() => {
        pointerDownPos.current = null;
        dragTriggered.current = false;
      }}
      className={cn(
        "group relative flex items-center justify-between gap-3 rounded-xl border p-3 transition-all duration-200 cursor-grab active:cursor-grabbing select-none touch-pan-y md:touch-none",
        isDragging
          ? "opacity-35 scale-95 border-dashed border-primary bg-primary/5"
          : card.priority === "emergency"
          ? "border-red-500/60 bg-red-500/5 ring-1 ring-red-500/30"
          : card.isHold
          ? "border-amber-500/60 bg-amber-500/5 ring-1 ring-amber-500/30"
          : isServing
          ? "border-teal-500/50 bg-linear-to-r from-card via-card to-teal-500/10 ring-1 ring-teal-500/30 shadow-xs hover:shadow-sm"
          : "border-border/70 bg-card hover:border-teal-500/40 hover:shadow-2xs",
      )}
    >
      {/* Left: Token Badge & Patient Info */}
      <div className="flex items-center gap-3 min-w-0">
        {/* Token Badge */}
        <div
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-xl font-display font-black leading-none tabular-nums shadow-2xs",
            card.priority === "emergency"
              ? "bg-red-600 text-white ring-2 ring-red-500/50 text-base animate-pulse font-black"
              : card.priority === "high"
              ? "bg-purple-600 text-white ring-2 ring-purple-500/40 text-base font-black"
              : card.isHold
              ? "bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-500/40 text-base"
              : isServing
              ? "bg-teal-600 text-white ring-2 ring-teal-500/30 text-lg"
              : card.status === "arrived"
              ? "bg-teal-500/15 text-teal-800 dark:text-teal-300 text-base"
              : card.status === "done"
              ? "bg-muted text-muted-foreground text-sm"
              : "bg-amber-500/10 text-amber-900 dark:text-amber-300 border border-amber-500/20 text-base",
          )}
        >
          <span>#{card.tokenNo}</span>
        </div>

        {/* Patient Details */}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="truncate font-semibold text-foreground text-xs sm:text-sm group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
              {card.patientName}
            </p>
            {card.priority === "emergency" && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-red-500/20 text-red-700 dark:text-red-300 font-black px-1.5 py-0.5 text-[9px] uppercase tracking-wide">
                ⚡ Emergency
              </span>
            )}
            {card.priority === "high" && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-purple-500/20 text-purple-700 dark:text-purple-300 font-bold px-1.5 py-0.5 text-[9px] uppercase tracking-wide">
                VIP
              </span>
            )}
            {card.isHold && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold px-1.5 py-0.5 text-[9px]">
                <Pause className="size-2" />
                <span>{card.holdReason || "Hold"}</span>
              </span>
            )}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            {card.gender ? (
              <span className="font-semibold text-foreground/80">
                {card.gender === "male" ? "M" : card.gender === "female" ? "F" : "O"}
              </span>
            ) : null}
            {card.gender ? <span>·</span> : null}
            {card.age ? <span>{card.age}y</span> : null}
            {card.age ? <span>·</span> : null}

            {card.source === "whatsapp" ? (
              <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                <MessageCircle className="size-2.5" />
                <span>WA</span>
              </span>
            ) : (
              <span className="text-muted-foreground font-medium">Walk-in</span>
            )}

            <span>·</span>
            <span className="flex items-center gap-1 font-mono">
              <Clock className="size-2.5 opacity-70" />
              <span>{card.waitLabel}</span>
            </span>

            {card.consultationFee !== undefined && card.consultationFee !== null ? (
              <>
                <span>·</span>
                <span className={cn(
                  "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                  card.paymentStatus === "paid"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                    : card.paymentStatus === "free"
                    ? "bg-purple-500/15 text-purple-700 dark:text-purple-300"
                    : "bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30"
                )}>
                  <span>{currencySymbol}{card.consultationFee} {card.paymentStatus === "paid" ? "Paid" : card.paymentStatus === "free" ? "Free" : "Due"}</span>
                </span>
              </>
            ) : null}

            {card.vitals && (card.vitals.bpSystolic || card.vitals.pulse) ? (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5 rounded-md bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium px-1.5 py-0.5 text-[10px]">
                  <Activity className="size-2.5" />
                  <span>{card.vitals.bpSystolic ? `${card.vitals.bpSystolic}/${card.vitals.bpDiastolic || ""}` : `${card.vitals.pulse}bpm`}</span>
                </span>
              </>
            ) : null}

            {card.digitalRx && card.digitalRx.medicines.length > 0 ? (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold px-1.5 py-0.5 text-[10px]">
                  <Pill className="size-2.5" />
                  <span>{card.digitalRx.medicines.length} Meds</span>
                </span>
              </>
            ) : null}

            {card.followUpDate ? (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  <Calendar className="size-2.5" />
                  <span>{card.followUpDate}</span>
                </span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {/* Right: Actions, Status Pill & Drag Grip Indicator */}
      <div className="flex items-center gap-1.5 shrink-0">
        {onPrint && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPrint(card);
            }}
            className="grid min-h-10 min-w-10 place-items-center rounded-md text-muted-foreground/70 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
            title="Print OPD Token Slip"
          >
            <Printer className="size-3.5" />
          </button>
        )}

        {isServing ? (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500/15 border border-teal-500/30 px-2.5 py-1 text-xs font-bold text-teal-800 dark:text-teal-300 shadow-2xs">
            <span className="relative flex size-2">
              <span className="pulse-ring-active absolute inline-flex h-full w-full rounded-full bg-teal-500" />
              <span className="relative inline-flex size-2 rounded-full bg-teal-600" />
            </span>
            <span>In Room</span>
          </span>
        ) : card.status === "done" ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="size-3.5" />
            <span>Done</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-lg bg-muted/80 border border-border/80 px-2 py-1 text-xs font-medium text-muted-foreground group-hover:border-primary/40 group-hover:text-foreground transition-colors">
            <GripVertical className="size-3 text-muted-foreground/60" />
            <span>{card.status === "booked" ? "Booked" : "Waiting"}</span>
          </span>
        )}
      </div>
    </article>
  );
}

function CardModal({
  card,
  canReschedule,
  onClose,
  onOpenHandoff,
  onOpenFinish,
  onOpenVitals,
  onOpenPayment,
  onOpenPrescription,
  onOpenPrint,
}: {
  card: QueueCard | null;
  canReschedule: boolean;
  onClose: () => void;
  onOpenHandoff?: (card: QueueCard) => void;
  onOpenFinish?: (card: QueueCard) => void;
  onOpenVitals?: (card: QueueCard) => void;
  onOpenPayment?: (card: QueueCard) => void;
  onOpenPrescription?: (card: QueueCard) => void;
  onOpenPrint?: (card: QueueCard) => void;
}) {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const currencySymbol = session.data?.clinic?.currencySymbol || (session.data?.clinic?.currency === "USD" ? "$" : "₹");
  const allowDigitalRx = session.data?.clinic?.allowDigitalRx !== false;
  const [visitDate, setVisitDate] = useState("");
  const [confirm, setConfirm] = useState<Extract<VisitStatus, "no_show" | "cancelled"> | null>(null);
  const [error, setError] = useState("");
  const revealed = useRevealedPhone(card?.patientId ?? "");

  const priorityMutation = useMutation({
    mutationFn: (priority: ApptPriority) => updateAppointmentPriority(card?.id ?? "", priority),
    onSuccess: async () => {
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  const holdMutation = useMutation({
    mutationFn: (hold: boolean) => updateAppointmentHold(card?.id ?? "", hold, hold ? "Patient stepped out" : null),
    onSuccess: async () => {
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  const status = useMutation({
    mutationFn: (next: VisitStatus) => updateAppointmentStatus(card?.id ?? "", next),
    onMutate: async (next) => {
      if (!card) return { previous: [] as Array<[readonly unknown[], Queue | undefined]> };
      const previous = await snapshotQueue(queryClient);
      writeVisit(queryClient, card.id, next);
      return { previous };
    },
    onSuccess: () => {
      setConfirm(null);
      setError("");
      onClose();
    },
    onError: (reason, _next, context) => {
      restoreQueue(queryClient, context?.previous);
      setError(messageOf(reason));
    },
    onSettled: async () => {
      await invalidateDeskQueries(queryClient);
    },
  });

  const reschedule = useMutation({
    mutationFn: () => rescheduleAppointment(card?.id ?? "", visitDate),
    onSuccess: async () => {
      setVisitDate("");
      setError("");
      await invalidateDeskQueries(queryClient);
      onClose();
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  const open = Boolean(card);
  const canRescheduleVisit =
    card?.status === "booked" ||
    card?.status === "arrived" ||
    card?.status === "in_consultation" ||
    card?.status === "no_show";
  const canMarkTerminal =
    card?.status === "booked" || card?.status === "arrived" || card?.status === "in_consultation";
  const canHandoff =
    card?.status === "booked" || card?.status === "arrived" || card?.status === "in_consultation";
  const isServing = card?.status === "in_consultation";
  const clinicTz = session.data?.clinic?.timezone || "Asia/Kolkata";

  useEffect(() => {
    setVisitDate("");
    setConfirm(null);
    setError("");
  }, [card?.id]);

  function setQuickDate(daysAhead: number) {
    setVisitDate(addDays(getClinicToday(clinicTz), daysAhead));
  }

  return (
    <Modal
      open={open}
      title={card ? `Token #${card.tokenNo}` : "Token Details"}
      description={card ? `${card.patientName} · Appointment Details` : undefined}
      onClose={() => {
        setConfirm(null);
        setError("");
        onClose();
      }}
    >
      {card && confirm ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
            <p className="font-semibold">
              {confirm === "no_show" ? "Mark patient as No-Show?" : "Cancel this appointment?"}
            </p>
            <p className="mt-1 text-xs opacity-90">
              Token #{card.tokenNo} will be moved to the Completed lane as {confirm === "no_show" ? "no-show" : "cancelled"}.
            </p>
          </div>

          {error ? <ErrorText>{error}</ErrorText> : null}

          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end">
            <Button className="action" type="button" variant="outline" onClick={() => setConfirm(null)}>
              Back
            </Button>
            <Button
              className="action"
              type="button"
              variant="destructive"
              disabled={status.isPending}
              onClick={() => status.mutate(confirm)}
            >
              {status.isPending ? "Updating…" : "Confirm"}
            </Button>
          </div>
        </div>
      ) : card ? (
        <div className="flex flex-col gap-4">
          {/* Patient Card Box */}
          <div className="rounded-2xl border border-border/80 bg-muted/20 p-4">
            <div className="flex items-center justify-between">
              <span className="font-display text-2xl font-bold text-foreground">#{card.tokenNo}</span>
              <span className="rounded-full border border-border/80 bg-card px-2.5 py-0.5 text-xs font-semibold capitalize text-foreground">
                {labelStatus(card)}
              </span>
            </div>

            <p className="mt-1.5 font-display text-lg font-bold text-foreground">{card.patientName}</p>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {card.gender ? (
                <>
                  <span className="capitalize font-semibold text-foreground">
                    {card.gender}
                  </span>
                  <span>·</span>
                </>
              ) : null}
              <span>{card.age ? `Age ${card.age}` : "Age not specified"}</span>
              <span>·</span>
              <span>Source: {card.source}</span>
              <span>·</span>
              <span>Status: {card.waitLabel}</span>
            </div>

            {/* Phone Info with Privacy Reveal */}
            <div className="mt-3 flex items-center justify-between rounded-xl border border-border/70 bg-card px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <Phone className="size-3.5 text-muted-foreground" />
                <span className="font-mono font-medium text-foreground">
                  {revealed.phone || card.phoneMasked}
                </span>
              </div>
              {revealed.phone ? (
                <div className="flex items-center gap-1.5">
                  <a
                    href={`https://wa.me/${revealed.phone.replace(/\D/g, "")}?text=${encodeURIComponent(
                      `Hello ${card.patientName}, this is regarding your visit (Token #${card.tokenNo}): `,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-bold shadow-2xs transition-all cursor-pointer"
                  >
                    <MessageCircle className="size-3" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={`tel:${revealed.phone}`}
                    className="flex items-center gap-1 rounded-lg border border-border bg-muted/60 hover:bg-muted text-foreground px-2 py-1 text-[11px] font-semibold transition-all"
                  >
                    <Phone className="size-3" />
                    <span>Call</span>
                  </a>
                </div>
              ) : (
                <button
                  type="button"
                  className="flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
                  onClick={() => revealed.reveal.mutate()}
                  disabled={revealed.reveal.isPending}
                >
                  <Lock className="size-3" />
                  {revealed.reveal.isPending ? "Decrypting…" : "Reveal & WhatsApp"}
                </button>
              )}
            </div>
          </div>

          {/* Follow-Up Card if already assigned */}
          {card.followUpDate ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <Calendar className="size-3.5" />
                  Follow-Up Scheduled: {card.followUpDate}
                </span>
                <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 uppercase">
                  {card.followUpStatus || "Scheduled"}
                </span>
              </div>
              {card.followUpNotes ? (
                <p className="mt-1.5 text-muted-foreground font-mono text-[11px] bg-background/60 p-2 rounded-lg border border-border/50">
                  {card.followUpNotes}
                </p>
              ) : null}
            </div>
          ) : null}

          {/* OPD Clinical & Queue Control Toolbar */}
          <div className="rounded-2xl border border-border/80 bg-muted/10 p-3 space-y-2.5">
            <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider block">
              OPD Controls & Clinical Actions
            </span>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {/* Priority Button */}
              <button
                type="button"
                disabled={priorityMutation.isPending}
                onClick={() => {
                  const nextPriority: ApptPriority =
                    card.priority === "emergency" ? "normal" : card.priority === "normal" ? "high" : "emergency";
                  priorityMutation.mutate(nextPriority);
                }}
                className={cn(
                  "p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1",
                  card.priority === "emergency"
                    ? "border-red-500 bg-red-500/15 text-red-700 dark:text-red-300 font-bold"
                    : card.priority === "high"
                    ? "border-purple-500 bg-purple-500/15 text-purple-700 dark:text-purple-300 font-bold"
                    : "border-border/80 bg-card text-foreground hover:bg-muted"
                )}
              >
                <AlertTriangle className={cn("size-4", card.priority === "emergency" ? "text-red-600 animate-pulse" : "text-amber-500")} />
                <span className="text-[11px] font-bold">
                  {card.priority === "emergency" ? "⚡ Emergency" : card.priority === "high" ? "VIP Priority" : "Priority: Normal"}
                </span>
              </button>

              {/* Hold / Park Button */}
              <button
                type="button"
                disabled={holdMutation.isPending}
                onClick={() => holdMutation.mutate(!card.isHold)}
                className={cn(
                  "p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1",
                  card.isHold
                    ? "border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold"
                    : "border-border/80 bg-card text-foreground hover:bg-muted"
                )}
              >
                {card.isHold ? <Play className="size-4 text-emerald-600" /> : <Pause className="size-4 text-amber-500" />}
                <span className="text-[11px] font-bold">
                  {card.isHold ? "▶️ Resume Call" : "⏸️ Hold / Park"}
                </span>
              </button>

              {/* Vitals Button */}
              <button
                type="button"
                onClick={() => onOpenVitals?.(card)}
                className="p-2.5 rounded-xl border border-border/80 bg-card text-foreground hover:bg-blue-500/10 hover:border-blue-500/40 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1"
              >
                <Activity className="size-4 text-blue-500" />
                <span className="text-[11px] font-bold">
                  {card.vitals ? "🩺 Edit Vitals" : "🩺 Log Vitals"}
                </span>
              </button>

              {/* Payment Button */}
              <button
                type="button"
                onClick={() => onOpenPayment?.(card)}
                className="p-2.5 rounded-xl border border-border/80 bg-card text-foreground hover:bg-emerald-500/10 hover:border-emerald-500/40 text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1"
              >
                <span className="font-bold text-sm text-emerald-500">{currencySymbol}</span>
                <span className="text-[11px] font-bold">
                  {card.paymentStatus === "paid" ? `${currencySymbol}${card.consultationFee || 0} Paid` : `${currencySymbol} OPD Billing`}
                </span>
              </button>
            </div>

            {/* Rx and Thermal Print Actions */}
            <div className={cn("grid gap-2 pt-0.5", allowDigitalRx && onOpenPrescription ? "grid-cols-2" : "grid-cols-1")}>
              {allowDigitalRx && onOpenPrescription ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenPrescription(card)}
                className="h-9 text-xs font-semibold border-emerald-500/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/10 gap-1.5"
              >
                <Pill className="size-3.5 text-emerald-600" />
                <span>{card.digitalRx ? "Digital Rx Prescription" : "+ 1-Min Digital Rx"}</span>
              </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenPrint?.(card)}
                className="h-9 text-xs font-semibold border-border/80 hover:bg-muted gap-1.5"
              >
                <Printer className="size-3.5 text-slate-600 dark:text-slate-400" />
                <span>Print Token Slip</span>
              </Button>
            </div>
          </div>

          {/* Active Consultation Fast Actions */}
          {isServing ? (
            <div className="flex flex-col gap-2 rounded-2xl border border-teal-500/30 bg-teal-500/5 p-3.5">
              <span className="text-xs font-bold text-teal-900 dark:text-teal-200">
                Doctor Consultation Actions
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-0.5">
                {onOpenFinish ? (
                  <Button
                    type="button"
                    className="font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs text-xs h-9 gap-1.5"
                    onClick={() => onOpenFinish(card)}
                  >
                    <CheckCircle2 className="size-3.5" />
                    <span>Complete & Recall</span>
                  </Button>
                ) : null}
                {onOpenHandoff ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="font-semibold border-teal-500/40 text-teal-800 dark:text-teal-300 hover:bg-teal-500/10 text-xs h-9 gap-1.5"
                    onClick={() => onOpenHandoff(card)}
                  >
                    <Workflow className="size-3.5" />
                    <span>Refer to Chamber</span>
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Reschedule & Referral */}
          {canRescheduleVisit || canHandoff ? (
            <div className="flex flex-col gap-3">
              {canHandoff && onOpenHandoff ? (
                <div className="flex items-center justify-between rounded-xl border border-border/70 bg-card p-3 text-xs">
                  <div>
                    <p className="font-semibold text-foreground">Cross-Chamber Referral</p>
                    <p className="text-muted-foreground text-[11px]">Transfer patient with a high priority token to another doctor.</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 text-xs gap-1 font-medium border-border/80 hover:bg-muted shrink-0"
                    onClick={() => onOpenHandoff(card)}
                  >
                    <Workflow className="size-3 text-teal-600" />
                    <span>Refer</span>
                  </Button>
                </div>
              ) : null}

              {canReschedule && canRescheduleVisit ? (
                <div className="rounded-2xl border border-border/80 bg-card p-4">
                  <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    Reschedule to Another Day
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQuickDate(1)}
                      className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      Tomorrow
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickDate(2)}
                      className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      In 2 days
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickDate(7)}
                      className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-medium hover:bg-muted"
                    >
                      In 1 week
                    </button>
                  </div>

                  <form
                    className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
                    onSubmit={(event) => {
                      event.preventDefault();
                      setError("");
                      reschedule.mutate();
                    }}
                  >
                    <input
                      className="field flex-1"
                      type="date"
                      aria-label="New visit date" value={visitDate}
                      onChange={(event) => setVisitDate(event.target.value)}
                      required
                    />
                    <Button
                      className="action w-full sm:w-fit font-semibold"
                      type="submit"
                      variant="outline"
                      disabled={reschedule.isPending || !visitDate}
                    >
                      {reschedule.isPending ? "Rescheduling…" : "Move Date"}
                    </Button>
                  </form>
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? <ErrorText>{error}</ErrorText> : null}

          {/* Danger Actions: No-Show or Cancel */}
          {canMarkTerminal ? (
            <div className="flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row sm:justify-end">
              <Button
                className="h-9 px-3 text-xs text-amber-600 hover:bg-amber-500/10"
                type="button"
                variant="ghost"
                onClick={() => setConfirm("no_show")}
              >
                <UserX className="size-3.5 mr-1" />
                Mark as No-Show
              </Button>
              <Button
                className="h-9 px-3 text-xs text-destructive hover:bg-destructive/10"
                type="button"
                variant="ghost"
                onClick={() => setConfirm("cancelled")}
              >
                <X className="size-3.5 mr-1" />
                Cancel Appointment
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

function FinishFollowUpModal({
  card,
  onClose,
}: {
  card: QueueCard;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [followUpDate, setFollowUpDate] = useState("");
  const [followUpNotes, setFollowUpNotes] = useState("");
  const [activeTab, setActiveTab] = useState<"recall" | "done">("recall");
  const [error, setError] = useState("");
  const [successNote, setSuccessNote] = useState("");

  const session = useQuery(sessionQuery);
  const clinicTz = session.data?.clinic?.timezone || "Asia/Kolkata";

  function setQuickDays(days: number) {
    setFollowUpDate(addDays(getClinicToday(clinicTz), days));
  }

  const finishMutation = useMutation({
    mutationFn: (withFollowUp: boolean) => {
      if (withFollowUp && !followUpDate) {
        throw new Error("Pick a follow-up date to book the next appointment");
      }
      return finishAppointmentWithFollowUp(card.id, {
        followUpDate: withFollowUp && followUpDate ? followUpDate : undefined,
        notes: withFollowUp && followUpNotes ? followUpNotes : undefined,
      });
    },
    onSuccess: async (result) => {
      setError("");
      await invalidateDeskQueries(queryClient);
      if (result.followUpDate && result.nextBooked && result.nextTokenNo != null) {
        setSuccessNote(`Visit completed. Next appointment booked for ${result.followUpDate} · Token #${result.nextTokenNo}.`);
        window.setTimeout(() => onClose(), 1200);
        return;
      }
      if (result.followUpDate && !result.nextBooked) {
        setSuccessNote(
          `Visit completed and recall saved for ${result.followUpDate}. Next appointment could not be auto-booked — use Appointments → Next appointment.`,
        );
        window.setTimeout(() => onClose(), 1800);
        return;
      }
      onClose();
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  return (
    <Modal
      open={true}
      size="lg"
      title="Complete Consultation & Discharge"
      description={`Finishing visit for Token #${card.tokenNo} · ${card.patientName}`}
      onClose={onClose}
    >
      <div className="flex flex-col gap-3.5">
        {/* Top Header: Patient Summary Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-500/25 bg-teal-500/5 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-foreground text-sm font-mono">Token #{card.tokenNo}</span>
            <span className="font-semibold text-foreground">{card.patientName}</span>
            <span className="text-muted-foreground">({card.age ? `${card.age}y · ` : ""}{card.phoneMasked})</span>
          </div>
          <span className="rounded-full bg-teal-600/15 border border-teal-600/30 text-teal-800 dark:text-teal-300 px-2.5 py-0.5 text-[11px] font-bold">
            Doctor Chamber · In Consultation
          </span>
        </div>

        {/* 2 Clear Options Toggle: (1) Reappointment / Recall vs (2) Direct Done */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-border/70 bg-muted/30 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("recall")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-bold transition-all cursor-pointer",
              activeTab === "recall"
                ? "bg-card text-foreground shadow-2xs border border-border/60"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <CalendarCheck className="size-4 text-primary" />
            <span>1. Schedule Follow-Up & Recall</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("done")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-bold transition-all cursor-pointer",
              activeTab === "done"
                ? "bg-card text-emerald-600 dark:text-emerald-400 shadow-2xs border border-border/60"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <CheckCircle2 className="size-4 text-emerald-600" />
            <span>2. Consultation Done (Direct Discharge)</span>
          </button>
        </div>

        {/* Content Area */}
        {activeTab === "recall" ? (
          /* Mode 1: 2-Column Responsive Layout - Fits within screen without scrolling */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Left Column: Automated Recall Interval */}
            <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-border/80 bg-card p-3 shadow-2xs">
              <div>
                <label className="text-xs font-bold text-foreground flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="size-3.5 text-primary" />
                    Automated WhatsApp Recall
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                    1-Tap Rebooking
                  </span>
                </label>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Pick return timeline. Patient automatically receives WhatsApp reminder with instant token reservation link.
                </p>

                {/* Quick Interval Pills */}
                <div className="grid grid-cols-3 gap-1.5 mt-2.5">
                  <button
                    type="button"
                    onClick={() => setQuickDays(7)}
                    className={cn(
                      "rounded-xl border px-2 py-1.5 text-xs font-bold transition-all cursor-pointer text-center",
                      followUpDate &&
                        followUpDate ===
                          new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
                        ? "bg-teal-600 text-white border-teal-600 shadow-2xs"
                        : "border-border/70 bg-muted/30 hover:bg-muted text-foreground",
                    )}
                  >
                    +7 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickDays(15)}
                    className={cn(
                      "rounded-xl border px-2 py-1.5 text-xs font-bold transition-all cursor-pointer text-center",
                      followUpDate &&
                        followUpDate ===
                          new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10)
                        ? "bg-teal-600 text-white border-teal-600 shadow-2xs"
                        : "border-border/70 bg-muted/30 hover:bg-muted text-foreground",
                    )}
                  >
                    +15 Days
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickDays(30)}
                    className={cn(
                      "rounded-xl border px-2 py-1.5 text-xs font-bold transition-all cursor-pointer text-center",
                      followUpDate &&
                        followUpDate ===
                          new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
                        ? "bg-teal-600 text-white border-teal-600 shadow-2xs"
                        : "border-border/70 bg-muted/30 hover:bg-muted text-foreground",
                    )}
                  >
                    +1 Month
                  </button>
                </div>
              </div>

              {/* Target Date Picker */}
              <div className="flex items-center gap-2 pt-2 border-t border-border/50">
                <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">Target Date:</span>
                <input
                  type="date"
                  className="h-8 flex-1 rounded-xl border border-border/80 bg-background/90 px-2.5 text-xs font-bold text-foreground outline-none cursor-pointer"
                  aria-label="Follow-up date" value={followUpDate}
                  onChange={(e) => setFollowUpDate(e.target.value)}
                />
              </div>
            </div>

            {/* Right Column: Digital Rx & Clinical Follow-up Advice */}
            <div className="flex flex-col justify-between gap-2 rounded-2xl border border-border/80 bg-card p-3 shadow-2xs">
              <label className="text-xs font-bold text-foreground flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <FileText className="size-3.5 text-teal-600" />
                  Clinical Advice & Digital Rx
                </span>
                <span className="text-[10px] text-muted-foreground">WhatsApp Delivery</span>
              </label>

              <textarea
                className="w-full flex-1 min-h-[4.5rem] rounded-xl border border-border/80 bg-background/90 p-2.5 text-xs font-medium leading-relaxed outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-all placeholder:text-muted-foreground/50 resize-none"
                placeholder="e.g. Continue Tab Telmisartan 40mg OD morning. Review BP on follow-up visit."
                aria-label="Follow-up notes" value={followUpNotes}
                onChange={(e) => setFollowUpNotes(e.target.value)}
              />

              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-1">
                <MessageCircle className="size-3.5 text-emerald-600 shrink-0" />
                <span>Patient automatically receives instructions & recall notification.</span>
              </div>
            </div>
          </div>
        ) : (
          /* Mode 2: Direct Done Confirmation View */
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-center flex flex-col items-center justify-center gap-2">
            <div className="grid size-10 place-items-center rounded-2xl bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 className="size-6" />
            </div>
            <div>
              <p className="font-display text-sm font-bold text-foreground">Mark Consultation Completed</p>
              <p className="text-xs text-muted-foreground max-w-md mt-0.5">
                Patient #{card.tokenNo} ({card.patientName}) will be discharged. Next patient in queue will advance, and a WhatsApp thank-you with 5-star Google review prompt will be dispatched.
              </p>
            </div>
          </div>
        )}

        {error ? <ErrorText>{error}</ErrorText> : null}
        {successNote ? (
          <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-900 dark:text-emerald-200">
            {successNote}
          </p>
        ) : null}

        {/* Modal Actions Footer */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 border-t border-border/50 pt-3">
          <Button
            type="button"
            variant="ghost"
            className="w-full sm:w-auto text-xs font-semibold cursor-pointer"
            onClick={onClose}
            disabled={finishMutation.isPending || Boolean(successNote)}
          >
            Cancel
          </Button>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            {activeTab === "recall" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={finishMutation.isPending || Boolean(successNote)}
                  className="w-full sm:w-auto text-xs font-semibold cursor-pointer rounded-xl border-border/80"
                  onClick={() => finishMutation.mutate(false)}
                >
                  Discharge without Recall
                </Button>
                <Button
                  type="button"
                  disabled={finishMutation.isPending || !followUpDate || Boolean(successNote)}
                  className="w-full sm:w-auto font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs text-xs gap-1.5 rounded-xl cursor-pointer"
                  onClick={() => finishMutation.mutate(true)}
                >
                  {finishMutation.isPending ? (
                    <>
                      <span className="size-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Booking next…
                    </>
                  ) : (
                    <>
                      <CalendarCheck className="size-3.5" />
                      Complete & Book Next
                    </>
                  )}
                </Button>
              </>
            ) : (
              <Button
                type="button"
                disabled={finishMutation.isPending}
                className="w-full sm:w-auto font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs text-xs gap-1.5 rounded-xl cursor-pointer"
                onClick={() => finishMutation.mutate(false)}
              >
                {finishMutation.isPending ? (
                  <>
                    <span className="size-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Completing…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-3.5" />
                    Complete Consultation (Done)
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function HandoffModal({
  card,
  doctors,
  onClose,
}: {
  card: QueueCard;
  doctors: Doctor[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [targetDoctorId, setTargetDoctorId] = useState(doctors[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const handoffMutation = useMutation({
    mutationFn: () =>
      handoffAppointment(card.id, {
        targetDoctorId,
        notes: notes || undefined,
      }),
    onSuccess: async () => {
      setError("");
      await invalidateDeskQueries(queryClient);
      onClose();
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  const selectedDoctor = doctors.find((d) => d.id === targetDoctorId);

  return (
    <Modal
      open={true}
      title="Cross-Chamber Referral & Handoff"
      description={`Transfer Token #${card.tokenNo} (${card.patientName}) to another doctor or chamber.`}
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4 mt-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!targetDoctorId) {
            setError("Please select a target doctor");
            return;
          }
          setError("");
          handoffMutation.mutate();
        }}
      >
        {/* Patient Banner */}
        <div className="flex items-center justify-between rounded-xl border border-border/80 bg-muted/30 p-3 text-xs">
          <div>
            <span className="font-bold text-foreground">Token #{card.tokenNo} · {card.patientName}</span>
            <p className="text-muted-foreground mt-0.5">{card.phoneMasked}</p>
          </div>
          <span className="rounded-md bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/20 px-2 py-0.5 text-xs font-semibold">
            Chamber Transfer
          </span>
        </div>

        {/* Destination Doctor Selection */}
        <div className="flex flex-col gap-2 rounded-2xl border border-border/80 bg-card p-3.5">
          <label className="text-xs font-bold text-foreground flex items-center justify-between">
            <span>Select Destination Doctor & Chamber *</span>
          </label>
          {doctors.length === 0 ? (
            <p className="text-xs text-muted-foreground py-2">
              No other active doctors found in this clinic for referral.
            </p>
          ) : (
            <div className="grid gap-2 max-h-48 overflow-y-auto pr-1">
              {doctors.map((doc) => {
                const isSelected = doc.id === targetDoctorId;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setTargetDoctorId(doc.id)}
                    className={cn(
                      "flex items-center justify-between p-2.5 rounded-xl border text-left transition-all",
                      isSelected
                        ? "border-teal-600 bg-teal-500/10 ring-1 ring-teal-500/30"
                        : "border-border/70 bg-card hover:bg-muted/40",
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="grid size-8 place-items-center rounded-lg bg-teal-500/15 text-teal-700 dark:text-teal-300 font-bold text-xs">
                        {doc.name.replace(/^(Dr\.?|Doctor)\s*/i, "").slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-semibold text-xs text-foreground">{doc.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {doc.specialty || "Specialist"} {doc.roomNumber ? `· Room ${doc.roomNumber}` : ""}
                        </p>
                      </div>
                    </div>
                    {isSelected ? (
                      <Check className="size-4 text-teal-600 shrink-0" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Priority Badge */}
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
          <Sparkles className="size-4 text-amber-600 shrink-0" />
          <p className="text-muted-foreground">
            <strong className="text-foreground">Priority Fast-Track Token:</strong> Patient will automatically receive a high-priority token for {selectedDoctor?.name ?? "the destination doctor"} so they don't have to wait from the back.
          </p>
        </div>

        {/* Referral Reason / Clinical Notes */}
        <div className="flex flex-col gap-2 rounded-2xl border border-border/80 bg-card p-3.5">
          <label className="text-xs font-bold text-foreground">
            Referral Reason & Notes
          </label>
          <div className="flex flex-wrap gap-1.5">
            {["ECG & Vitals Check", "Injection / Dressing", "Second Opinion", "Lab Investigations", "Follow-up Review"].map(
              (tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setNotes((prev) => (prev ? `${prev}, ${tag}` : tag))}
                  className="rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-[11px] font-medium hover:bg-muted text-muted-foreground"
                >
                  + {tag}
                </button>
              ),
            )}
          </div>
          <textarea
            className="field min-h-[4rem] text-xs leading-relaxed font-sans placeholder:text-muted-foreground/60 mt-1"
            rows={2}
            placeholder="e.g. Referred for ECG & Echo review after preliminary BP check."
            aria-label="Referral notes" value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {error ? <ErrorText>{error}</ErrorText> : null}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 border-t border-border/50 pt-3">
          <Button
            type="button"
            variant="ghost"
            className="w-full sm:w-auto text-xs"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={handoffMutation.isPending || !targetDoctorId || doctors.length === 0}
            className="w-full sm:w-auto font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs text-xs gap-1.5"
          >
            {handoffMutation.isPending ? (
              <>
                <span className="size-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Transferring…
              </>
            ) : (
              <>
                <Workflow className="size-3.5" />
                Transfer & Issue Priority Token
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}


function DragGhost({ card, x, y }: { card: QueueCard; x: number; y: number }) {
  return (
    <div
      className="pointer-events-none fixed z-100 -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/20 bg-linear-to-br from-primary to-primary/90 px-4 py-3 text-primary-foreground shadow-2xl backdrop-blur-md rotate-2"
      style={{ left: x, top: y }}
    >
      <div className="flex items-center gap-2">
        <span className="font-display text-3xl font-extrabold leading-none tabular-nums">#{card.tokenNo}</span>
        <span className="size-2 rounded-full bg-emerald-400 animate-pulse" />
      </div>
      <p className="mt-1 max-w-44 truncate text-xs font-semibold">{card.patientName}</p>
    </div>
  );
}

function labelStatus(card: QueueCard) {
  if (card.status === "in_consultation") return "with doctor";
  if (card.status === "no_show") return "no-show";
  return card.status.replaceAll("_", " ");
}

function acceptDrop(card: QueueCard, lane: string | null): DropLane | null {
  if (lane === "serving") {
    if (card.status !== "in_consultation") return "serving";
  }
  if (lane === "done") {
    if (card.status !== "done") return "done";
  }
  if (lane === "waiting") {
    if (card.status !== "arrived" && card.status !== "booked") return "waiting";
  }
  return null;
}

function laneFromPoint(x: number, y: number) {
  const node = document.elementFromPoint(x, y);
  return node?.closest("[data-lane]")?.getAttribute("data-lane") ?? null;
}

function messageOf(error: unknown) {
  return error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Something went wrong";
}

async function snapshotQueue(queryClient: QueryClient) {
  await queryClient.cancelQueries({ queryKey: ["queue"] });
  return queryClient.getQueriesData<Queue>({ queryKey: ["queue"] });
}

function writeVisit(queryClient: QueryClient, cardId: string, status: VisitStatus) {
  queryClient.setQueriesData<Queue>({ queryKey: ["queue"] }, (current) =>
    current ? applyVisit(current, cardId, status) : current,
  );
}

function restoreQueue(
  queryClient: QueryClient,
  previous: Array<[readonly unknown[], Queue | undefined]> | undefined,
) {
  previous?.forEach(([key, data]) => {
    queryClient.setQueryData(key, data);
  });
}
