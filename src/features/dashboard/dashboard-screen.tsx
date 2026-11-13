"use client";

import { ResponsiveTable } from "@/components/ui/responsive-table";
import { sessionQuery } from "@/api/auth/auth.api";
import Link from "next/link";
import { ApiError } from "@/api/client";
import { useDesk } from "@/api/desk/desk";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { useClinicNow, useClinicToday } from "@/lib/clinic-clock";
import { doctorsQuery, type Doctor } from "@/api/doctors/doctors.api";
import { type QueueCard } from "@/api/queue/queue.api";
import { AvatarMark, ErrorText, Page, PageHeader, Panel, StatusDot } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { WalkInModal } from "@/features/queue/walk-in-modal";
import { Skeleton } from "@/components/ui/skeleton";
import { isDeskRole, isOwnerRole } from "@/lib/roles";
import { isLocationComplete } from "@/lib/india";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Hourglass,
  Plus,
  Stethoscope,
  X,
  MapPin,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DashboardLiveTable, type PatientRowItem } from "./dashboard-live-table";
import { dashboardOverviewQuery } from "@/api/dashboard/dashboard.api";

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
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInDoctorId, setWalkInDoctorId] = useState<string | null>(null);
  const [tokenCreatedToast, setTokenCreatedToast] = useState<{ tokenNo: number; doctorName: string } | null>(null);
  const [liveStatusFilter, setLiveStatusFilter] = useState<
    "all" | "serving" | "waiting" | "done" | "whatsapp" | "walkin"
  >("all");

  const role = session.data.role;
  const ownId = role === "doctor" ? session.data.doctorId : null;
  const desk = isDeskRole(role);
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
      next: lane?.waiting[0] ?? null,
    };
  });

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

  function handleOpenWalkIn(docId?: string) {
    setWalkInDoctorId(docId || roster[0]?.id || null);
    setWalkInOpen(true);
  }

  const greeting = getGreeting(timezone, now);
  const dateFormatted = formatDashboardDate(now, timezone, dateFormat);

  return (
    <Page className="gap-4 sm:gap-5">
      {failed ? <ErrorText>{messageOf(failed)}</ErrorText> : null}

      {owner && !isLocationComplete(session.data.clinic) ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-primary/25 bg-primary/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <MapPin className="size-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">Add your clinic&apos;s address</p>
              <p className="text-xs text-muted-foreground">
                Patients see it on WhatsApp, the token slip, and prescriptions. Takes a minute.
              </p>
            </div>
          </div>
          <Link
            href="/app/settings#clinic-address"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-brand"
          >
            Add address
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      ) : null}

      {tokenCreatedToast ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-success/25 bg-success/10 px-3.5 py-2.5 text-sm text-success">
          <p>
            Token <strong>#{tokenCreatedToast.tokenNo}</strong> issued for {tokenCreatedToast.doctorName}.
          </p>
          <button type="button" onClick={() => setTokenCreatedToast(null)} className="rounded-md p-1 hover:bg-success/20" aria-label="Dismiss">
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <PageHeader
        hero
        title={`${greeting}, ${staffName}`}
        detail={`${dateFormatted} · ${roster.length} doctor${roster.length === 1 ? "" : "s"} on duty`}
        action={
          <>
            {desk ? (
              <Button type="button" className="h-10 px-4" onClick={() => handleOpenWalkIn()}>
                <Plus className="size-3.5" />
                Walk-in Patient
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="h-10 px-4"
              onClick={() => {
                openQueue(roster[0]?.id);
              }}
            >
              Open queue
              <ArrowRight className="size-3.5" />
            </Button>
          </>
        }
      />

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

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <RoomBoard pending={loading} serving={mounted ? serving : []} onOpen={openDoctor} onOpenCard={() => openDoctor(serving[0]?.doctor.id)} />
        <NextBoard pending={loading} nextUp={mounted ? nextUp : []} onOpen={openQueue} onOpenCard={() => openQueue(nextUp[0]?.doctor.id)} />
      </div>

      <Panel className="overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-[15px] font-bold tracking-[-0.02em]">Doctors</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {isDoctorLogin ? "Your lane · today + lifetime" : "Today's lanes"}
            </p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">{rows.length} on roster</span>
        </div>
        {loading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center gap-3 rounded-lg border border-border/60 p-3">
                <Skeleton className="size-9 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-36 max-w-full" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="h-7 w-16 shrink-0" />
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-muted-foreground">
            {owner ? "Add doctors to start queues." : "No active doctors yet."}
            {owner ? (
              <div className="mt-3">
                <Button type="button" variant="outline" size="sm" onClick={() => router.push("/app/doctors")}>
                  Add doctor
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <ResponsiveTable className=" w-full min-w-[720px] table-fixed border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="w-[34%] px-4 py-2.5">Doctor</th>
                  <th className="w-[24%] px-4 py-2.5">Now</th>
                  <th className="w-[10%] px-4 py-2.5 text-right">Wait</th>
                  <th className="w-[10%] px-4 py-2.5 text-right">{isDoctorLogin ? "Today" : "Done"}</th>
                  {isDoctorLogin ? <th className="w-[10%] px-4 py-2.5 text-right">Lifetime</th> : null}
                  <th className="w-[22%] px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ doctor, waiting: w, serving: s, done: d, patientsCheckedTotal: checked, delay: del, next: n }) => (
                  <DoctorLaneRow
                    key={doctor.id}
                    doctor={doctor}
                    today={today}
                    waiting={w}
                    serving={s}
                    done={d}
                    doneLabel={isDoctorLogin ? "Today" : "Done"}
                    lifetime={isDoctorLogin ? checked : undefined}
                    delay={del}
                    next={n}
                    onOpen={() => openQueue(doctor.id)}
                    onAddWalkIn={() => handleOpenWalkIn(doctor.id)}
                    canWalkIn={desk}
                  />
                ))}
              </tbody>
            </ResponsiveTable>
          </div>
        )}
      </Panel>

      <DashboardLiveTable
        patients={allPatients}
        doctors={roster}
        statusFilter={liveStatusFilter}
        onStatusFilterChange={setLiveStatusFilter}
        onOpenDesk={(doctorId, stage) => (stage === "serving" ? openDoctor(doctorId) : openQueue(doctorId))}
      />

      {desk ? (
        <WalkInModal
          open={walkInOpen}
          onClose={() => setWalkInOpen(false)}
          doctors={roster}
          defaultDoctorId={walkInDoctorId || undefined}
          onCreated={(card, doctorName) => {
            setTokenCreatedToast({ tokenNo: card.tokenNo, doctorName });
            playCallingChime();
            void invalidateDeskQueries(queryClient);
          }}
        />
      ) : null}
    </Page>
  );
}

function DoctorLaneRow({
  doctor,
  today,
  waiting,
  serving,
  done,
  doneLabel = "Done",
  lifetime,
  delay,
  next,
  onOpen,
  onAddWalkIn,
  canWalkIn = true,
}: {
  doctor: Doctor;
  today: string;
  waiting: number;
  serving: QueueCard | null;
  done: number;
  doneLabel?: string;
  lifetime?: number;
  delay: number;
  next: QueueCard | null;
  onOpen: () => void;
  onAddWalkIn: () => void;
  canWalkIn?: boolean;
}) {
  const away = doctor.leaves.some((leave) => leave.leaveDate.slice(0, 10) === today);

  return (
    <tr
      className="cursor-pointer border-b border-border/70 last:border-0 hover:bg-muted/40 transition-colors"
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      tabIndex={0}
      aria-label={`Open queue for ${doctor.name}`}
    >
      <td data-label="Doctor" className="px-4 py-3 align-middle">
        <div className="flex items-center gap-3">
          <AvatarMark name={doctor.name} className="size-8.5 rounded-lg text-xs" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-foreground">{doctor.name}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
              <span>{doctor.specialty ?? "General"}</span>
              <span>·</span>
              {away ? (
                <StatusDot tone="danger" label="On Leave" />
              ) : delay > 0 ? (
                <StatusDot tone="warn" label={`+${delay}m late`} />
              ) : serving ? (
                <StatusDot tone="ok" label="In Room" pulse />
              ) : (
                <StatusDot tone="ok" label="Ready" />
              )}
            </div>
          </div>
        </div>
      </td>
      <td data-label="Now" className="px-4 py-3 align-middle">
        {serving ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-bold text-primary">
              #{serving.tokenNo}
            </span>
            <span className="truncate text-xs font-medium text-foreground">{serving.patientName.split(" ")[0]}</span>
          </div>
        ) : next ? (
          <span className="text-xs text-muted-foreground">Next #{next.tokenNo}</span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </td>
      <td data-label="Waiting" className="px-4 py-3 text-right align-middle font-bold tabular-nums text-foreground">
        {waiting}
      </td>
      <td data-label={doneLabel} className="px-4 py-3 text-right align-middle tabular-nums text-muted-foreground font-medium">
        {done}
      </td>
      {lifetime != null ? (
        <td data-label="Lifetime" className="px-4 py-3 text-right align-middle tabular-nums text-muted-foreground font-medium">
          {lifetime}
        </td>
      ) : null}
      <td data-label="Actions" className="px-4 py-3 align-middle">
        <div className="flex justify-end gap-1.5 whitespace-nowrap">
          {canWalkIn ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1 px-2.5 text-xs font-semibold"
              onClick={(event) => {
                event.stopPropagation();
                onAddWalkIn();
              }}
            >
              <Plus className="size-3" />
              Walk-in
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1 px-2.5 text-xs font-semibold hover:border-primary/40 hover:text-primary"
            onClick={(event) => {
              event.stopPropagation();
              onOpen();
            }}
          >
            Queue
            <ArrowRight className="size-3" />
          </Button>
        </div>
      </td>
    </tr>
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

function RoomBoard({
  pending,
  serving,
  onOpen,
  onOpenCard,
}: {
  pending: boolean;
  serving: Array<{ doctor: { id: string; name: string }; card: QueueCard }>;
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
            <span className="size-2 rounded-full bg-primary animate-pulse" />
            <h2 className="text-[15px] font-bold tracking-tight text-foreground group-hover:text-primary transition-colors">
              Now in Room
            </h2>
          </div>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
            {serving.length} active
          </span>
        </button>

        {pending ? (
          <Skeleton className="mt-4 h-16 rounded-xl" />
        ) : serving.length === 0 ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 p-6 text-center">
            <Stethoscope className="size-6 text-muted-foreground/60" />
            <p className="mt-2 text-xs font-medium text-muted-foreground">All consultation rooms are currently free.</p>
          </div>
        ) : (
          <ul className="mt-4 flex flex-col gap-1.5">
            {serving.map(({ doctor, card }) => (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => onOpen(doctor.id)}
                  className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-muted/20 px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-card"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/15 font-mono text-xs font-bold text-primary">
                    #{card.tokenNo}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">{card.patientName}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{doctor.name}</p>
                  </div>
                  <span className="shrink-0 text-xs text-primary font-medium flex items-center gap-1">
                    Desk <ArrowRight className="size-3" />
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

function playCallingChime() {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.15, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };
    playTone(587.33, now, 0.28);
    playTone(880, now + 0.16, 0.38);
  } catch {
    // Ignore audio restrictions
  }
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
    return now.toLocaleDateString();
  }
}

function messageOf(error: unknown) {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The desk could not load.";
}
