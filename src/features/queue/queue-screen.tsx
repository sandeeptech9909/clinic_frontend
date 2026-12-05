"use client";

import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import dynamic from "next/dynamic";

import { sessionQuery } from "@/api/auth/auth.api";
import { useSelectedDoctor } from "@/api/desk/desk";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import {
  queueQuery,
  remindPatient,
  remindPayment,
  updateAppointmentPayment,
  updateAppointmentStatus,
  type QueueCard,
  type VisitStatus,
} from "@/api/queue/queue.api";
import { toast } from "@/components/ui/toaster";
import { toastPayReminderResult } from "@/lib/pay-reminder-toast";
import { ErrorText, Page } from "@/components/shell/page";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Skeleton } from "@/components/ui/skeleton";
import { getClinicToday } from "@/lib/dates";
import { landingUrl } from "@/lib/apps";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Filter,
  Plus,
  RotateCcw,
  Stethoscope,
  Tv,
  ZoomIn,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  DragState,
  DropLane,
  QueueFilter,
  acceptDrop,
  laneFromPoint,
  messageOf,
  playCallingChime,
  restoreQueue,
  snapshotQueue,
  writeVisit,
} from "./queue-helpers";
import { Column } from "./components/column";
import { DragGhost } from "./components/drag-ghost";

// Opened on demand: loaded when first shown, not with the page.
const ThermalReceiptModal = dynamic(
  () =>
    import("@/components/queue/thermal-receipt-modal").then(
      (mod) => mod.ThermalReceiptModal,
    ),
  { ssr: false },
);
const VitalsModal = dynamic(
  () =>
    import("@/components/queue/vitals-modal").then((mod) => mod.VitalsModal),
  { ssr: false },
);
const PaymentModal = dynamic(
  () =>
    import("@/components/queue/payment-modal").then((mod) => mod.PaymentModal),
  { ssr: false },
);
const PrescriptionModal = dynamic(
  () =>
    import("@/components/queue/prescription-modal").then(
      (mod) => mod.PrescriptionModal,
    ),
  { ssr: false },
);
const CardModal = dynamic(
  () => import("./components/card-modal").then((mod) => mod.CardModal),
  { ssr: false },
);
const FinishFollowUpModal = dynamic(
  () =>
    import("./components/finish-follow-up-modal").then(
      (mod) => mod.FinishFollowUpModal,
    ),
  { ssr: false },
);
const HandoffModal = dynamic(
  () => import("./components/handoff-modal").then((mod) => mod.HandoffModal),
  { ssr: false },
);

export function QueueScreen() {
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const queryClient = useQueryClient();

  const lockedDoctor =
    session.data?.role === "doctor" ? session.data.doctorId : null;
  const clinicTimezone = session.data?.clinic?.timezone || "Asia/Kolkata";
  const {
    doctorId: selected,
    date,
    setDoctorId,
    setDate,
  } = useSelectedDoctor(
    lockedDoctor,
    doctors.data?.[0]?.id ?? "",
    clinicTimezone,
  );

  const [detailId, setDetailId] = useState<string | null>(null);
  const [finishModalCard, setFinishModalCard] = useState<QueueCard | null>(
    null,
  );
  const [handoffModalCard, setHandoffModalCard] = useState<QueueCard | null>(
    null,
  );
  const [printModalCard, setPrintModalCard] = useState<QueueCard | null>(null);
  const [vitalsModalCard, setVitalsModalCard] = useState<QueueCard | null>(
    null,
  );
  const [paymentModalCard, setPaymentModalCard] = useState<QueueCard | null>(
    null,
  );
  const [prescriptionModalCard, setPrescriptionModalCard] =
    useState<QueueCard | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [boardError, setBoardError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<QueueFilter>("all");

  // "All doctors": every doctor's line on one board. Kept on this page only, so the Doctor Desk and
  // Walk-in keep their own chosen doctor.
  const [allDoctorsChoice, setAllDoctors] = useState(false);
  // Per screen: big numbers for a desk read from afar, and the Done lane folded away.
  const [large, setLarge] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  useEffect(() => {
    try {
      setLarge(localStorage.getItem("queue:large") === "1");
      setDoneOpen(localStorage.getItem("queue:done-open") === "1");
    } catch {
      // Storage blocked: the defaults stay.
    }
  }, []);
  const toggleDone = () => {
    remember("queue:done-open", !doneOpen);
    setDoneOpen(!doneOpen);
  };
  const remember = (key: string, on: boolean) => {
    try {
      localStorage.setItem(key, on ? "1" : "0");
    } catch {
      // Storage blocked: it only lasts for this visit.
    }
  };
  const doctorList = doctors.data ?? [];
  const allDoctors = allDoctorsChoice && !lockedDoctor && doctorList.length > 1;
  const queue = useQuery({
    ...queueQuery(selected, date),
    enabled: Boolean(selected && date) && !allDoctors,
  });
  const allQueues = useQueries({
    queries: allDoctors
      ? doctorList.map((doctor) => queueQuery(doctor.id, date))
      : [],
  });
  const tag = (card: QueueCard, doctor: { id: string }) => ({
    ...card,
    doctorId: card.doctorId ?? doctor.id,
  });
  const doctorNameOf = (card: QueueCard) =>
    doctorList.find((doctor) => doctor.id === card.doctorId)?.name;
  const board = allDoctors
    ? {
        waiting: allQueues.flatMap((result, index) =>
          (result.data?.waiting ?? []).map((card) =>
            tag(card, doctorList[index]!),
          ),
        ),
        serving: allQueues.flatMap((result, index) =>
          result.data?.nowServing
            ? [tag(result.data.nowServing, doctorList[index]!)]
            : [],
        ),
        done: allQueues.flatMap((result, index) =>
          (result.data?.done ?? []).map((card) =>
            tag(card, doctorList[index]!),
          ),
        ),
      }
    : {
        waiting: queue.data?.waiting ?? [],
        serving: queue.data?.nowServing ? [queue.data.nowServing] : [],
        done: queue.data?.done ?? [],
      };
  const boardPending = allDoctors
    ? allQueues.some((result) => result.isPending)
    : queue.isPending;
  const boardFailed = allDoctors
    ? allQueues.find((result) => result.isError)?.error
    : queue.isError
      ? queue.error
      : null;
  const waiting = board.waiting;
  const serving = board.serving;
  const done = board.done;
  const cards = [...waiting, ...serving, ...done];
  // Whose room is taken: Call in is offered only for a doctor whose room is free.
  const busyDoctors = new Set(serving.map((card) => card.doctorId ?? selected));

  const cardsRef = useRef(cards);
  cardsRef.current = cards;

  // A doctor alone in the clinic (no reception) also takes fees and sends receipts here.
  const desk =
    session.data?.role !== "doctor" || session.data?.soloDesk === true;
  const clinic = session.data?.clinic;
  const clinicSlug = clinic?.slug || "clinic";
  const country = clinic?.country || "IN";
  const currencySymbol = "₹";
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
      phoneMatches(card.phoneMasked, queryLower);
    if (!textMatch) return false;

    if (filterType === "waiting")
      return card.status === "booked" || card.status === "arrived";
    if (filterType === "emergency")
      return card.priority === "emergency" || card.priority === "high";
    if (filterType === "hold") return Boolean(card.isHold);
    if (filterType === "whatsapp") return card.source === "whatsapp";
    if (filterType === "walkin") return card.source !== "whatsapp";
    return true;
  };

  const filteredWaiting = waiting.filter(matches);
  const filteredServing = serving.filter(matches);
  const filteredDone = done.filter(matches);
  // The Done lane also keeps cancelled and no-show visits, so say how many were really seen (the dashboard counts only those).
  const doneSummary = (() => {
    const seen = filteredDone.filter((card) => card.status === "done").length;
    const cancelled = filteredDone.filter(
      (card) => card.status === "cancelled",
    ).length;
    const noShow = filteredDone.filter(
      (card) => card.status === "no_show",
    ).length;
    const parts = [`${seen} done`];
    if (cancelled) parts.push(`${cancelled} cancelled`);
    if (noShow) parts.push(`${noShow} no-show`);
    return parts.length > 1 ? parts.join(" · ") : "Finished today";
  })();

  // Waiting lane: ask a patient on WhatsApp to come in now (once per visit).
  const remind = useMutation({
    mutationFn: (card: QueueCard) => remindPatient(card.id),
    onSuccess: async (result, card) => {
      toast.success(
        result.alreadySent
          ? `${card.patientName} was already asked to come in.`
          : `${card.patientName} is asked on WhatsApp to come in now.`,
      );
      await queryClient.invalidateQueries({ queryKey: ["queue"] });
    },
    onError: (error) => toast.error(error),
  });
  const payRemind = useMutation({
    mutationFn: (card: QueueCard) => remindPayment(card.id),
    onSuccess: async (result, card) => {
      toastPayReminderResult(result, card.patientName);
      await queryClient.invalidateQueries({ queryKey: ["queue"] });
    },
    onError: (error) => toast.error(error),
  });
  // The fee came in at the desk: one tap on the card, in cash or by UPI.
  const quickPay = useMutation({
    mutationFn: ({ card, mode }: { card: QueueCard; mode: "cash" | "upi" }) =>
      updateAppointmentPayment(card.id, {
        consultationFee: card.consultationFee ?? 0,
        paymentStatus: "paid",
        paymentMode: mode,
      }),
    onSuccess: async (_result, { card, mode }) => {
      toast.success(
        `₹${card.consultationFee} from ${card.patientName} marked paid (${mode === "cash" ? "cash" : "UPI"}).`,
      );
      await invalidateDeskQueries(queryClient);
    },
    onError: (error) => toast.error(error),
  });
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
      if (card.status === "booked")
        await updateAppointmentStatus(card.id, "arrived");
      playCallingChime();
      await updateAppointmentStatus(card.id, "in_consultation");
    },
    onMutate: async ({ card, lane }) => {
      const previous = await snapshotQueue(queryClient);
      const targetStatus: VisitStatus =
        lane === "done"
          ? "done"
          : lane === "waiting"
            ? "arrived"
            : "in_consultation";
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
      const over = card
        ? acceptDrop(card, laneFromPoint(event.clientX, event.clientY))
        : null;
      setDrag((current) =>
        current && current.cardId === cardId
          ? { ...current, x: event.clientX, y: event.clientY, over }
          : current,
      );
    }
    function up(event: PointerEvent) {
      const card = cardsRef.current.find((item) => item.id === cardId);
      const over = card
        ? acceptDrop(card, laneFromPoint(event.clientX, event.clientY))
        : null;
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

  const publicTvUrl =
    selected && !allDoctors
      ? `${landingUrl()}/q/${clinicSlug}/${selected}`
      : null;
  const smartTvUrl =
    clinic?.allowTvDisplay && selected && !allDoctors
      ? `${landingUrl()}/tv/${clinicSlug}/${selected}`
      : null;
  const allowDigitalRx = clinic?.allowDigitalRx !== false;
  return (
    <Page className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden lg:overflow-hidden">
      <h1 className="sr-only">Queue</h1>

      <ListToolbar
        className="shrink-0 rounded-xl border border-border bg-card p-2 sm:p-2.5"
        search={searchQuery}
        onSearch={setSearchQuery}
        placeholder="Name, number or mobile"
        filterTitle="Filter queue"
        activeCount={filterType !== "all" ? 1 : 0}
        onReset={() => setFilterType("all")}
        quick={
          <>
            <Select
              variant="pill"
              icon={<Stethoscope className="size-3.5 shrink-0 text-primary" />}
              wrapperClassName="min-w-0"
              className="min-w-0"
              value={allDoctors ? "all" : selected}
              disabled={Boolean(lockedDoctor)}
              onChange={(event) => {
                if (event.target.value === "all") return setAllDoctors(true);
                setAllDoctors(false);
                setDoctorId(event.target.value);
              }}
              aria-label="Select doctor"
            >
              {!lockedDoctor && doctorList.length > 1 ? (
                <option value="all">All doctors</option>
              ) : null}
              {(doctors.data ?? []).map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  {doctor.name}
                  {doctor.isActive && doctor.onDuty === false ? " · off duty" : ""}
                </option>
              ))}
            </Select>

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
          <Select
            variant="pill"
            icon={<Filter className="size-3 shrink-0 text-muted-foreground" />}
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as QueueFilter)}
            aria-label="Filter queue"
          >
            <option value="all">All ({cards.length})</option>
            <option value="waiting">Waiting ({waiting.length})</option>
            <option value="emergency">
              Emergency (
              {cards.filter((c) => c.priority === "emergency").length})
            </option>
            <option value="hold">
              On hold ({cards.filter((c) => c.isHold).length})
            </option>
            <option value="whatsapp">WhatsApp</option>
            <option value="walkin">Walk-in</option>
          </Select>
        }
        secondary={
          <>
            <button
              type="button"
              onClick={() => {
                remember("queue:large", !large);
                setLarge(!large);
              }}
              aria-pressed={large}
              title={
                large
                  ? "Normal size"
                  : "Bigger numbers and names, easy to read from the desk"
              }
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors",
                large
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border/80 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <ZoomIn className="size-4" />
              <span className="sm:sr-only">
                {large ? "Normal size" : "Large view"}
              </span>
            </button>
            {smartTvUrl && (
              <a
                href={smartTvUrl}
                target="_blank"
                rel="noreferrer"
                title="Open the waiting-room TV screen"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border/80 bg-card px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Tv className="size-4 text-primary" />
                <span className="sm:sr-only">Waiting-room TV</span>
              </a>
            )}
            {publicTvUrl && (
              <a
                href={publicTvUrl}
                target="_blank"
                rel="noreferrer"
                title="Open the patient tracker page"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border/80 bg-card px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ExternalLink className="size-4" />
                <span className="sm:sr-only">Patient tracker</span>
              </a>
            )}
          </>
        }
        primary={
          // A doctor without reception adds walk-ins to their own queue too.
          desk || lockedDoctor ? (
            <Link
              href={
                selected && !allDoctors
                  ? `/app/walk-in?doctorId=${encodeURIComponent(selected)}`
                  : "/app/walk-in"
              }
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-brand transition-opacity hover:opacity-90"
              aria-label="Add walk-in patient"
            >
              <Plus className="size-4 sm:size-3.5" />
              <span className="hidden sm:inline">Walk-in Patient</span>
            </Link>
          ) : null
        }
      />

      {boardFailed ? <ErrorText>{messageOf(boardFailed)}</ErrorText> : null}
      {boardError ? <ErrorText>{boardError}</ErrorText> : null}

      {/* 4. Three Kanban Columns (Waiting, In Consultation, Completed) */}
      {boardPending ? (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-3">
          {[0, 1, 2].map((col) => (
            <div
              key={col}
              className="flex flex-col gap-2.5 rounded-2xl border border-border/80 bg-muted/15 p-3"
            >
              <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="size-6 rounded-full" />
              </div>
              {[0, 1, 2].map((card) => (
                <div
                  key={card}
                  className="space-y-2 rounded-xl border border-border/70 bg-card p-3"
                >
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
        <>
          <div className="-mb-1 flex shrink-0 flex-wrap items-center justify-between gap-2 px-1">
            {/* The day in one line: who is here, who is coming, the room, and anything holding the line up. */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted-foreground">
              <span>
                <b className="font-semibold text-foreground tabular-nums">
                  {waiting.length}
                </b>{" "}
                waiting
              </span>
              <span aria-hidden>·</span>
              <span>
                <b className="font-semibold text-foreground tabular-nums">
                  {waiting.filter((card) => card.status === "arrived").length}
                </b>{" "}
                at the clinic
              </span>
              <span aria-hidden>·</span>
              <span>
                <b className="font-semibold text-foreground tabular-nums">
                  {waiting.filter((card) => card.status === "booked").length}
                </b>{" "}
                on the way
              </span>
              <span aria-hidden>·</span>
              <span>
                <b className="font-semibold text-foreground tabular-nums">
                  {serving.length}
                </b>{" "}
                in room
              </span>
              {!allDoctors && doctors.data?.find((doctor) => doctor.id === selected)?.onDuty === false ? (
                <span
                  className="rounded-full bg-warning/12 px-2 py-0.5 font-semibold text-warning"
                  title="Online booking is closed and nobody new is called in. The desk can still add walk-ins; they wait until the doctor goes on duty."
                >
                  Off duty · not calling patients
                </span>
              ) : null}
              {!allDoctors && queue.data?.paused ? (
                <span className="rounded-full bg-warning/12 px-2 py-0.5 font-semibold text-warning">
                  Paused
                </span>
              ) : null}
              {!allDoctors && (queue.data?.delayMinutes ?? 0) > 0 ? (
                <span className="rounded-full bg-warning/12 px-2 py-0.5 font-semibold text-warning">
                  Doctor {queue.data?.delayMinutes} min late
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={toggleDone}
              aria-expanded={doneOpen}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold ring-1 transition-colors",
                doneOpen
                  ? "bg-success/10 text-success ring-success/30"
                  : "bg-card text-muted-foreground ring-border hover:text-foreground",
              )}
            >
              <CheckCircle2 className="size-3.5" />
              Done today · {filteredDone.length}
              <span className="text-[11.5px] font-medium opacity-80">
                {doneOpen ? "Hide" : "Show"}
              </span>
            </button>
          </div>
          <div
            className={cn(
              "grid shrink-0 items-stretch gap-3 lg:min-h-0 lg:flex-1 lg:shrink",
              // Waiting gets the most room; the room itself holds one patient.
              doneOpen
                ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]"
                : "lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]",
            )}
          >
            {/* Waiting Column */}
            <Column
              title="Waiting"
              emptyText="Nobody waiting"
              emptyHint="New walk-ins and bookings for this doctor show here."
              subtitle="Booked and arrived"
              badgeColor="bg-warning/10 text-warning border-warning/25"
              topBorder="border-t(-4) border-t-warning"
              lane="waiting"
              cards={filteredWaiting}
              drag={drag}
              onDragStart={setDrag}
              onOpen={setDetailId}
              onPrint={setPrintModalCard}
              onRemind={(card) => remind.mutate(card)}
              remindingId={
                remind.isPending ? (remind.variables?.id ?? null) : null
              }
              onPayRemind={desk ? (card) => payRemind.mutate(card) : undefined}
              payRemindingId={
                payRemind.isPending ? (payRemind.variables?.id ?? null) : null
              }
              timeZone={timezone}
              onQuickPay={
                desk
                  ? (card, mode) => quickPay.mutate({ card, mode })
                  : undefined
              }
              allowUpi={clinic?.allowDeskUpi === true}
              onTakeFee={desk ? (card) => setPaymentModalCard(card) : undefined}
              large={large}
              onArrive={(card) => drop.mutate({ card, lane: "waiting" })}
              onCallIn={(card) =>
                busyDoctors.has(card.doctorId ?? selected)
                  ? undefined
                  : (target) => drop.mutate({ card: target, lane: "serving" })
              }
              doctorLabelOf={allDoctors ? doctorNameOf : undefined}
            />

            {/* Active Consultation Column */}
            <Column
              title="Now"
              emptyText="Room is free"
              emptyHint="Drag a waiting patient here, or open them and call them in."
              subtitle="In consultation"
              badgeColor="bg-primary/15 text-primary border-primary/30"
              topBorder="border-t(-4) border-t-primary"
              lane="serving"
              isServingLane
              cards={filteredServing}
              drag={drag}
              onDragStart={setDrag}
              onOpen={setDetailId}
              onPrint={setPrintModalCard}
              onPayRemind={desk ? (card) => payRemind.mutate(card) : undefined}
              payRemindingId={
                payRemind.isPending ? (payRemind.variables?.id ?? null) : null
              }
              timeZone={timezone}
              onQuickPay={
                desk
                  ? (card, mode) => quickPay.mutate({ card, mode })
                  : undefined
              }
              allowUpi={clinic?.allowDeskUpi === true}
              onTakeFee={desk ? (card) => setPaymentModalCard(card) : undefined}
              large={large}
              onArrive={(card) => drop.mutate({ card, lane: "waiting" })}
              onCallIn={(card) =>
                busyDoctors.has(card.doctorId ?? selected)
                  ? undefined
                  : (target) => drop.mutate({ card: target, lane: "serving" })
              }
              doctorLabelOf={allDoctors ? doctorNameOf : undefined}
            />

            {/* Completed Column: only when opened from "Done today" above the lanes */}
            {doneOpen ? (
              <Column
                title="Done"
                onToggleCollapsed={toggleDone}
                emptyText="No one finished yet"
                emptyHint="Patients move here when the doctor finishes."
                subtitle={doneSummary}
                badgeColor="bg-success/10 text-success border-success/25"
                topBorder="border-t(-4) border-t-success"
                lane="done"
                cards={filteredDone}
                drag={drag}
                onDragStart={setDrag}
                onOpen={setDetailId}
                onPrint={setPrintModalCard}
                onPayRemind={
                  desk ? (card) => payRemind.mutate(card) : undefined
                }
                payRemindingId={
                  payRemind.isPending ? (payRemind.variables?.id ?? null) : null
                }
                timeZone={timezone}
                onQuickPay={
                  desk
                    ? (card, mode) => quickPay.mutate({ card, mode })
                    : undefined
                }
                allowUpi={clinic?.allowDeskUpi === true}
                onTakeFee={
                  desk ? (card) => setPaymentModalCard(card) : undefined
                }
                large={large}
                onArrive={(card) => drop.mutate({ card, lane: "waiting" })}
                onCallIn={(card) =>
                  busyDoctors.has(card.doctorId ?? selected)
                    ? undefined
                    : (target) => drop.mutate({ card: target, lane: "serving" })
                }
                doctorLabelOf={allDoctors ? doctorNameOf : undefined}
              />
            ) : null}
          </div>
        </>
      )}

      {dragged && drag ? (
        <DragGhost card={dragged} x={drag.x} y={drag.y} />
      ) : null}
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
          // Only a doctor or the owner signs a prescription; reception prints it.
          allowDigitalRx && session.data?.role !== "receptionist"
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
          doctors={(doctors.data ?? []).filter(
            (d) => d.id !== (handoffModalCard.doctorId ?? selected),
          )}
          onClose={() => setHandoffModalCard(null)}
        />
      )}
      {printModalCard && (
        <ThermalReceiptModal
          card={printModalCard}
          doctorName={
            (doctors.data ?? []).find(
              (d) => d.id === (printModalCard.doctorId ?? selected),
            )?.name
          }
          doctorId={printModalCard.doctorId ?? selected}
          clinicName={clinic?.name}
          clinicSlug={clinicSlug}
          clinicAddress={clinic?.address}
          clinicPhone={clinic?.phone}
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
          gstin={clinic?.gstin}
          allowItemized={
            clinic?.allowReports === true && clinic?.kind !== "lab"
          }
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

/**
 * Mobile search without showing numbers: the desk sees only the last four digits, so a typed number
 * (or just its last digits) matches the patient whose number ends that way.
 */
function phoneMatches(masked: string | null | undefined, query: string) {
  if (!masked) return false;
  const typed = query.replace(/\D/g, "");
  const last = masked.replace(/\D/g, "");
  if (typed.length < 3 || !last) return masked.toLowerCase().includes(query);
  return typed.length >= last.length
    ? typed.endsWith(last)
    : last.endsWith(typed);
}
