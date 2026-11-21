"use client";

import { Select } from "@/components/ui/select";
import dynamic from "next/dynamic";

import { sessionQuery } from "@/api/auth/auth.api";
import { useSelectedDoctor } from "@/api/desk/desk";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { queueQuery, remindPatient, remindPayment, updateAppointmentStatus, type QueueCard, type VisitStatus } from "@/api/queue/queue.api";
import { toast } from "@/components/ui/toaster";
import { toastPayReminderResult } from "@/lib/pay-reminder-toast";
import { ErrorText, Page } from "@/components/shell/page";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Skeleton } from "@/components/ui/skeleton";
import { getClinicToday } from "@/lib/dates";
import { landingUrl } from "@/lib/apps";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, ExternalLink, Filter, Plus, RotateCcw, Stethoscope, Tv } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DragState, DropLane, QueueFilter, acceptDrop, laneFromPoint, messageOf, playCallingChime, restoreQueue, snapshotQueue, writeVisit } from "./queue-helpers";
import { Column } from "./components/column";
import { DragGhost } from "./components/drag-ghost";

// Opened on demand: loaded when first shown, not with the page.
const ThermalReceiptModal = dynamic(() => import("@/components/queue/thermal-receipt-modal").then((mod) => mod.ThermalReceiptModal), { ssr: false });
const VitalsModal = dynamic(() => import("@/components/queue/vitals-modal").then((mod) => mod.VitalsModal), { ssr: false });
const PaymentModal = dynamic(() => import("@/components/queue/payment-modal").then((mod) => mod.PaymentModal), { ssr: false });
const PrescriptionModal = dynamic(() => import("@/components/queue/prescription-modal").then((mod) => mod.PrescriptionModal), { ssr: false });
const CardModal = dynamic(() => import("./components/card-modal").then((mod) => mod.CardModal), { ssr: false });
const FinishFollowUpModal = dynamic(() => import("./components/finish-follow-up-modal").then((mod) => mod.FinishFollowUpModal), { ssr: false });
const HandoffModal = dynamic(() => import("./components/handoff-modal").then((mod) => mod.HandoffModal), { ssr: false });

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

  // A doctor alone in the clinic (no reception) also takes fees and sends receipts here.
  const desk = session.data?.role !== "doctor" || session.data?.soloDesk === true;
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
  // The Done lane also keeps cancelled and no-show visits, so say how many were really seen (the dashboard counts only those).
  const doneSummary = (() => {
    const seen = filteredDone.filter((card) => card.status === "done").length;
    const cancelled = filteredDone.filter((card) => card.status === "cancelled").length;
    const noShow = filteredDone.filter((card) => card.status === "no_show").length;
    const parts = [`${seen} done`];
    if (cancelled) parts.push(`${cancelled} cancelled`);
    if (noShow) parts.push(`${noShow} no-show`);
    return parts.length > 1 ? parts.join(" · ") : "Finished today";
  })();

  // Waiting lane: ask a patient on WhatsApp to come in now (once per visit).
  const remind = useMutation({
    mutationFn: (card: QueueCard) => remindPatient(card.id),
    onSuccess: async (result, card) => {
      toast.success(result.alreadySent ? `${card.patientName} was already asked to come in.` : `${card.patientName} is asked on WhatsApp to come in now.`);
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
        placeholder="Search patients"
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
              <option value="emergency">Emergency ({cards.filter((c) => c.priority === "emergency").length})</option>
              <option value="hold">On hold ({cards.filter((c) => c.isHold).length})</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="walkin">Walk-in</option>
            </Select>
        }
        secondary={
          <>
            {smartTvUrl && (
              <a
                href={smartTvUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-2.5 py-1.5 text-xs font-bold text-primary shadow-2xs transition-colors hover:bg-primary/20"
              >
                <Tv className="size-3.5 text-primary" />
                <span>Waiting-room TV</span>
                <ExternalLink className="size-3 text-primary/70" />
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
          // A doctor without reception adds walk-ins to their own queue too.
          desk || lockedDoctor ? (
            <Link
              href={selected ? `/app/walk-in?doctorId=${encodeURIComponent(selected)}` : "/app/walk-in"}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-brand transition-opacity hover:opacity-90"
              aria-label="Add walk-in patient"
            >
              <Plus className="size-4 sm:size-3.5" />
              <span className="hidden sm:inline">Walk-in Patient</span>
            </Link>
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
            remindingId={remind.isPending ? (remind.variables?.id ?? null) : null}
            onPayRemind={desk ? (card) => payRemind.mutate(card) : undefined}
            payRemindingId={payRemind.isPending ? (payRemind.variables?.id ?? null) : null}
            timeZone={timezone}
          />

          {/* Active Consultation Column */}
          <Column
            title="Now"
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
            payRemindingId={payRemind.isPending ? (payRemind.variables?.id ?? null) : null}
            timeZone={timezone}
          />

          {/* Completed Column */}
          <Column
            title="Done"
            subtitle={doneSummary}
            badgeColor="bg-success/10 text-success border-success/25"
            topBorder="border-t(-4) border-t-success"
            lane="done"
            cards={filteredDone}
            drag={drag}
            onDragStart={setDrag}
            onOpen={setDetailId}
            onPrint={setPrintModalCard}
            onPayRemind={desk ? (card) => payRemind.mutate(card) : undefined}
            payRemindingId={payRemind.isPending ? (payRemind.variables?.id ?? null) : null}
            timeZone={timezone}
          />
        </div>
      )}

      {dragged && drag ? <DragGhost card={dragged} x={drag.x} y={drag.y} /> : null}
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
          doctors={(doctors.data ?? []).filter((d) => d.id !== selected)}
          onClose={() => setHandoffModalCard(null)}
        />
      )}
      {printModalCard && (
        <ThermalReceiptModal
          card={printModalCard}
          doctorName={(doctors.data ?? []).find((d) => d.id === selected)?.name}
          doctorId={selected}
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
          allowItemized={clinic?.allowReports === true && clinic?.kind !== "lab"}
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
