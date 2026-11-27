"use client";

import { CareAlerts } from "@/features/care/care-alerts";
import { sessionQuery } from "@/api/auth/auth.api";
import Link from "next/link";
import { ApiError } from "@/api/client";
import { useDesk } from "@/api/desk/desk";
import { useClinicNow, useClinicToday } from "@/lib/clinic-clock";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { type QueueCard } from "@/api/queue/queue.api";
import { ErrorText, Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isDeskRole, isOwnerRole } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Hourglass,
  Plus,
  Stethoscope,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DashboardLiveTable, type PatientRowItem } from "./dashboard-live-table";
import { TodayCollection } from "./today-collection";
import { DayClosePanel } from "./day-close-panel";
import { DueAgingPanel } from "./due-aging-panel";
import { PatientDuesPanel } from "./patient-dues-panel";
import { SetupChecklist } from "@/features/onboarding/setup-checklist";
import { dashboardOverviewQuery } from "@/api/dashboard/dashboard.api";
import { DoctorFocus, DoctorQueueList, PatientOverview } from "./doctor-board";

export function DashboardScreen() {
  // Session + roster suspend into the page Suspense boundary (Next App Router).
  const session = useSuspenseQuery(sessionQuery);
  const doctors = useSuspenseQuery(doctorsQuery);
  const timezone = session.data.clinic?.timezone || "Asia/Kolkata";
  const dateFormat = session.data.clinic?.dateFormat || "DD/MM/YYYY";
  const now = useClinicNow();
  const today = useClinicToday(timezone);
  const overview = useQuery({
    ...dashboardOverviewQuery(today),
    // Never paint yesterday's board after the clinic day rolls forward.
    placeholderData: undefined,
  });
  const queryClient = useQueryClient();
  const [mounted, setMounted] = useState(false);
  const [liveStatusFilter, setLiveStatusFilter] = useState<
    "all" | "serving" | "waiting" | "done" | "whatsapp" | "walkin"
  >("all");

  const role = session.data.role;
  const ownId = role === "doctor" ? session.data.doctorId : null;
  const desk = isDeskRole(role, session.data?.soloDesk === true);
  const owner = isOwnerRole(role);
  const staffName = mounted ? (session.data.name ?? "Team") : "Team";
  const roster = doctors.data.filter((doctor) => {
    if (ownId) return doctor.id === ownId;
    return doctor.isActive;
  });

  const lanes = useMemo(() => overview.data?.lanes ?? [], [overview.data?.lanes]);
  const isDoctorLogin = role === "doctor";
  const rows = roster.map((doctor) => {
    const lane = lanes.find((l) => l.doctor.id === doctor.id);
    return {
      doctor,
      waiting: lane?.waiting.length ?? 0,
      serving: lane?.nowServing ?? null,
      // Today's checked only — cancelled / no-show are not "done".
      done: lane?.done.filter((card) => card.status === "done").length ?? 0,
      patientsCheckedTotal: lane?.patientsCheckedTotal ?? 0,
      delay: lane?.delayMinutes ?? 0,
      paused: Boolean(lane?.paused),
      next: lane?.waiting[0] ?? null,
      line: lane?.waiting ?? [],
    };
  });
  const [pickedDoctor, setPickedDoctor] = useState<string | null>(null);
  // The busiest doctor is shown first, so the board opens on someone with patients.
  const focusRow =
    rows.find((row) => row.doctor.id === pickedDoctor) ??
    [...rows].sort((a, b) => Number(Boolean(b.serving)) - Number(Boolean(a.serving)) || b.waiting - a.waiting)[0] ??
    null;

  const allPatients: PatientRowItem[] = useMemo(() => {
    const list: PatientRowItem[] = [];
    for (const lane of lanes) {
      if (lane.nowServing) {
        list.push({
          ...lane.nowServing,
          doctor: {
            id: lane.doctor.id,
            name: lane.doctor.name,
            roomNumber: lane.doctor.roomNumber,
          },
          stage: "serving",
        });
      }
      for (const card of lane.waiting) {
        list.push({
          ...card,
          doctor: {
            id: lane.doctor.id,
            name: lane.doctor.name,
            roomNumber: lane.doctor.roomNumber,
          },
          stage: "waiting",
        });
      }
      for (const card of lane.done) {
        // Do not treat cancelled / no-show as "checked" — that inflated Done vs the Checked KPI.
        const stage =
          card.status === "cancelled"
            ? "cancelled"
            : card.status === "no_show"
              ? "no_show"
              : "done";
        list.push({
          ...card,
          doctor: {
            id: lane.doctor.id,
            name: lane.doctor.name,
            roomNumber: lane.doctor.roomNumber,
          },
          stage,
        });
      }
    }
    return list;
  }, [lanes]);

  const waiting = overview.data?.summary.waiting ?? rows.reduce((s, r) => s + r.waiting, 0);
  const whatsappWaiting = overview.data?.summary.whatsappWaiting ?? 0;
  const walkinWaiting = overview.data?.summary.walkinWaiting ?? 0;

  const serving =
    overview.data?.serving.map((s) => ({
      doctor: { id: s.doctor.id, name: s.doctor.name },
      card: s.card,
    })) ?? rows.flatMap((r) => (r.serving ? [{ doctor: { id: r.doctor.id, name: r.doctor.name }, card: r.serving }] : []));

  // Today's completed consultations only (status=done). Lifetime totals stay on the doctors table.
  const doneToday =
    overview.data?.summary.done ??
    allPatients.filter((p) => p.stage === "done").length;
  const doneKpi = doneToday;
  const late = rows.filter((row) => row.delay > 0);

  const totalToday = overview.data?.summary.totalToday ?? (waiting + serving.length + doneToday);
  const completionRate =
    overview.data?.summary.completionRate ?? (totalToday > 0 ? Math.round((doneToday / totalToday) * 100) : 0);

  const nextUp =
    overview.data?.nextUp.map((item) => ({
      doctor: { id: item.doctor.id, name: item.doctor.name },
      card: item.card,
    })) ?? [];

  const { setDesk } = useDesk();
  const router = useRouter();
  const loading = !mounted || (overview.isPending && !overview.data);
  const failed = overview.isError ? overview.error : null;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Drop any cached overview rows that belong to another clinic day.
  useEffect(() => {
    if (!overview.data?.date || overview.data.date === today) return;
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  }, [overview.data?.date, today, queryClient]);

  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview", today] });
  }, [today, queryClient]);

  function openQueue(doctorId?: string) {
    const id = doctorId || ownId || roster[0]?.id;
    if (id) setDesk({ doctorId: id, date: today });
    router.push("/app/queue");
  }

  function openDoctor(doctorId?: string) {
    const id = doctorId || ownId || serving[0]?.doctor.id || roster[0]?.id;
    if (id) setDesk({ doctorId: id, date: today });
    router.push("/app/doctor");
  }

  function openDone() {
    // Show today's checked list on this board so the KPI count matches what is visible.
    setLiveStatusFilter("done");
    window.requestAnimationFrame(() => {
      document.getElementById("todays-patients")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function walkInHref(docId?: string) {
    const id = docId || roster[0]?.id;
    return id ? `/app/walk-in?doctorId=${encodeURIComponent(id)}` : "/app/walk-in";
  }

  const greeting = getGreeting(timezone, now);
  const dateFormatted = formatDashboardDate(now, timezone, dateFormat);

  return (
    <Page>
      {failed ? <ErrorText>{messageOf(failed)}</ErrorText> : null}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <span className="inline-flex max-w-full items-center gap-2 rounded-xl border border-border/70 bg-card px-3 py-1.5 text-[13px] font-medium text-foreground shadow-2xs">
            <CalendarDays className="size-4 shrink-0 text-primary" />
            <span className="truncate">
              {dateFormatted} · {roster.length} doctor{roster.length === 1 ? "" : "s"} on duty
            </span>
          </span>
          <h1 className="mt-3 truncate text-[24px] font-semibold tracking-[-0.03em] text-foreground sm:text-[30px]">
            {greeting}, {staffName}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" className="h-11 rounded-xl px-4" onClick={() => openQueue(focusRow?.doctor.id ?? roster[0]?.id)}>
            Open queue
            <ArrowRight className="size-4" />
          </Button>
          {desk ? (
            <Link href={walkInHref(focusRow?.doctor.id)} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-brand transition-opacity hover:opacity-90">
              <Plus className="size-4" />
              Walk-in patient
            </Link>
          ) : null}
        </div>
      </div>

      {owner ? <SetupChecklist /> : null}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-card p-4 shadow-card">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="size-6 rounded-lg" />
              </div>
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-2.5 w-28" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <KpiCard label="Waiting" icon={Hourglass} tone="warning" value={waiting} hint={waiting > 0 ? `${whatsappWaiting} WhatsApp · ${walkinWaiting} walk-in` : "Lobby is clear"} onClick={() => openQueue(ownId || roster[0]?.id)} />
          <KpiCard label="In room" icon={Stethoscope} tone="primary" value={serving.length} hint={serving.length ? `${serving.length} consult${serving.length === 1 ? "" : "s"} now` : "Rooms are free"} live={serving.length > 0} onClick={() => openDoctor(serving[0]?.doctor.id)} />
          <KpiCard
            label={isDoctorLogin ? "Checked" : "Done"}
            icon={CheckCircle2}
            tone="success"
            value={doneKpi}
            hint={
              doneToday > 0
                ? isDoctorLogin
                  ? `${doneToday} checked today`
                  : `${completionRate}% of today`
                : isDoctorLogin
                  ? "No patients checked today"
                  : "No visits yet"
            }
            onClick={openDone}
          />
          <KpiCard label="Delayed" icon={Clock3} tone="muted" value={late.length} hint={late.length ? `${late.length} lane${late.length === 1 ? "" : "s"} behind` : "On time"} hot={late.length > 0} onClick={() => openQueue(late[0]?.doctor.id)} />
        </div>
      )}

      <CareAlerts />

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)_minmax(0,1.1fr)]">
        <DoctorQueueList rows={rows} selectedId={focusRow?.doctor.id ?? null} onSelect={setPickedDoctor} loading={loading} />
        <DoctorFocus
          row={focusRow}
          loading={loading}
          canWalkIn={desk}
          walkInHref={walkInHref(focusRow?.doctor.id)}
          onOpenQueue={() => openQueue(focusRow?.doctor.id)}
          onOpenDesk={() => openDoctor(focusRow?.doctor.id)}
        />
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5 md:col-span-2 xl:col-span-1">
          <PatientOverview today={today} enabled={owner && mounted} />
          <NextBoard pending={loading} nextUp={mounted ? nextUp : []} onOpen={openQueue} onOpenCard={() => openQueue(nextUp[0]?.doctor.id)} />
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 xl:grid-cols-2 [&>*]:min-w-0">
      <TodayCollection
        lanes={lanes}
        title={isDoctorLogin ? "Your collection today" : "Today's collection"}
        canManageRefunds={!isDoctorLogin && (session.data.role === "owner" || session.data.role === "receptionist")}
      />
      {!isDoctorLogin && (session.data.role === "owner" || session.data.role === "receptionist") ? (
        <>
          <DueAgingPanel />
          <PatientDuesPanel />
          <DayClosePanel date={today} />
        </>
      ) : null}
      </div>
      <DashboardLiveTable
        patients={allPatients}
        doctors={roster}
        statusFilter={liveStatusFilter}
        onStatusFilterChange={setLiveStatusFilter}
        onOpenDesk={(doctorId, stage) => (stage === "serving" ? openDoctor(doctorId) : openQueue(doctorId))}
      />

    </Page>
  );
}
const KPI_TONES = {
  warning: "bg-warning/10 text-warning border-warning/20",
  primary: "bg-primary/10 text-primary border-primary/20",
  success: "bg-success/10 text-success border-success/20",
  destructive: "bg-destructive/10 text-destructive border-destructive/20",
  muted: "bg-muted text-muted-foreground border-border/80",
} as const;

function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone,
  live = false,
  hot = false,
  onClick,
}: {
  label: string;
  value: number;
  hint?: string;
  icon: typeof Clock3;
  tone: keyof typeof KPI_TONES;
  live?: boolean;
  hot?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Open ${label}`}
      className={cn(
        "group relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-card p-4 text-left shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-pop focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:hover:translate-y-0 sm:p-5",
        hot ? "border-destructive/40" : live ? "border-primary/40" : "border-border/80",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-muted-foreground">
          {label}
          {live ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-1.5 py-px text-[10px] font-bold text-primary">
              <span className="size-1.5 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
              Live
            </span>
          ) : null}
        </p>
        <span
          className={cn(
            "grid size-9.5 shrink-0 place-items-center rounded-xl border transition-transform duration-200 group-hover:scale-105 shadow-2xs",
            KPI_TONES[hot ? "destructive" : tone],
          )}
        >
          <Icon className="size-4.5" />
        </span>
      </div>
      <div className="mt-3">
        <p className="text-[32px] font-bold leading-none tracking-tight tabular-nums text-foreground">{value}</p>
        {hint ? <p className="mt-2 truncate text-xs font-medium text-muted-foreground">{hint}</p> : null}
      </div>
    </button>
  );
}
function NextBoard({
  pending,
  nextUp,
  onOpen,
  onOpenCard,
}: {
  pending: boolean;
  nextUp: Array<{ doctor: { id: string; name: string }; card: QueueCard }>;
  onOpen: (doctorId: string) => void;
  onOpenCard: () => void;
}) {
  return (
    <Panel className="flex min-h-48 flex-col justify-between p-4 sm:p-5">
      <div>
        <button
          type="button"
          onClick={onOpenCard}
          className="flex w-full items-center justify-between gap-2 text-left group"
        >
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-warning" />
            <h2 className="text-[15px] font-bold tracking-tight text-foreground group-hover:text-primary transition-colors">
              Up Next
            </h2>
          </div>
          <span className="rounded-full bg-warning/10 px-2 py-0.5 text-xs font-bold text-warning">
            {nextUp.length} waiting
          </span>
        </button>

        {pending ? (
          <Skeleton className="mt-4 h-16 rounded-xl" />
        ) : nextUp.length === 0 ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 p-6 text-center">
            <Hourglass className="size-6 text-muted-foreground/60" />
            <p className="mt-2 text-xs font-medium text-muted-foreground">Lobby queue is clear. No patients waiting.</p>
          </div>
        ) : (
          <ul className="mt-4 flex flex-col gap-1.5">
            {nextUp.map(({ doctor, card }, index) => (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => onOpen(doctor.id)}
                  className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-muted/20 px-3 py-2.5 text-left transition-colors hover:border-warning/40 hover:bg-card"
                >
                  <span className="w-5 shrink-0 text-center font-mono text-xs font-semibold text-muted-foreground">
                    {index + 1}
                  </span>
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-warning/15 font-mono text-xs font-bold text-warning">
                    #{card.tokenNo}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">{card.patientName}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{doctor.name}</p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground font-medium flex items-center gap-1">
                    Queue <ArrowRight className="size-3" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}

function getGreeting(timeZone = "Asia/Kolkata", now = new Date()) {
  try {
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", {
        timeZone,
        hour: "numeric",
        hour12: false,
      }).format(now),
    );
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  } catch {
    const hour = now.getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  }
}

function formatDashboardDate(
  now: Date,
  timeZone = "Asia/Kolkata",
  _dateFormat: "DD/MM/YYYY" = "DD/MM/YYYY",
) {
  try {
    const locale = "en-IN";
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    })
      .format(now)
      .replace(/\./g, "")
      .replace(/,/g, "")
      .replace(/\s+/g, " ")
      .trim();
  } catch {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(now);
  }
}

function messageOf(error: unknown) {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The desk could not load.";
}
