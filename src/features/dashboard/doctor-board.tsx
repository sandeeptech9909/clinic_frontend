"use client";

import type { Doctor } from "@/api/doctors/doctors.api";
import type { QueueCard } from "@/api/queue/queue.api";
import { reportSummaryQuery } from "@/api/reports/reports.api";
import { Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { EmptyNote, InfoRow, PanelHead, PersonRow, Segmented } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Clock3,
  DoorOpen,
  Hourglass,
  ListOrdered,
  MessageCircle,
  PauseCircle,
  Plus,
  Stethoscope,
  UserRound,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

export type LaneRow = {
  doctor: Doctor;
  waiting: number;
  serving: QueueCard | null;
  done: number;
  delay: number;
  paused: boolean;
  next: QueueCard | null;
  line: QueueCard[];
};

function Initials({ name, photoUrl, size = "md" }: { name: string; photoUrl?: string | null; size?: "md" | "lg" }) {
  const label = name.replace(/^(dr\.?\s*)/i, "").trim().slice(0, 1).toUpperCase() || "D";
  const box = size === "lg" ? "size-24 rounded-3xl text-3xl" : "size-11 rounded-full text-sm";
  return photoUrl ? (
    <img src={photoUrl} alt="" className={cn(box, "shrink-0 border border-border/60 object-cover")} />
  ) : (
    <span className={cn(box, "grid shrink-0 place-items-center bg-primary/10 font-semibold text-primary")}>{label}</span>
  );
}

function laneStatus(row: LaneRow) {
  if (row.paused) return { label: "Paused", tone: "bg-warning/10 text-warning" };
  if (row.serving) return { label: "In room", tone: "bg-primary/10 text-primary" };
  if (row.waiting > 0) return { label: `${row.waiting} waiting`, tone: "bg-amber-500/10 text-amber-700 dark:text-amber-300" };
  return { label: "Free", tone: "bg-muted text-muted-foreground" };
}

/** "Doctor queue": every doctor on today's roster as a card; pick one to see their day. */
export function DoctorQueueList({
  rows,
  selectedId,
  onSelect,
  loading,
}: {
  rows: LaneRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading: boolean;
}) {
  const [filter, setFilter] = useState<"all" | "busy" | "free">("all");
  const shown = rows.filter((row) => (filter === "all" ? true : filter === "busy" ? row.serving || row.waiting > 0 : !row.serving && row.waiting === 0));
  return (
    <Panel className="flex min-h-0 flex-col gap-4">
      <PanelHead icon={Users} title="Doctor queue" hint={`${rows.length} on today's roster`} />
      <Segmented
        value={filter}
        onChange={setFilter}
        label="Doctors"
        className="w-full [&>button]:flex-1 [&>button]:justify-center"
        options={[
          { value: "all", label: "All", count: rows.length },
          { value: "busy", label: "Busy" },
          { value: "free", label: "Free" },
        ]}
      />
      <div className="-mx-1 flex max-h-[34rem] flex-col gap-2.5 overflow-y-auto px-1 pb-1">
        {loading ? (
          [0, 1, 2].map((row) => <Skeleton key={row} className="h-[76px] w-full rounded-2xl" />)
        ) : shown.length === 0 ? (
          <EmptyNote icon={Stethoscope} title={rows.length ? "No doctor in this view" : "No doctors on duty"} />
        ) : (
          shown.map((row) => {
            const status = laneStatus(row);
            return (
              <PersonRow
                key={row.doctor.id}
                selected={row.doctor.id === selectedId}
                onClick={() => onSelect(row.doctor.id)}
                avatar={<Initials name={row.doctor.name} photoUrl={row.doctor.photoUrl} />}
                title={row.doctor.name}
                subtitle={row.doctor.specialty || "Doctor"}
                meta={
                  <div className="flex flex-wrap items-center gap-1.5 pl-14">
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", status.tone)}>{status.label}</span>
                    {row.serving ? <span className="text-[11px] text-muted-foreground">#{row.serving.tokenNo} in room</span> : null}
                    {row.done ? <span className="text-[11px] text-muted-foreground">{row.done} done</span> : null}
                  </div>
                }
              />
            );
          })
        )}
      </div>
    </Panel>
  );
}

function stageLabel(card: QueueCard, serving: boolean) {
  if (serving) return { text: "In room", tone: "bg-primary text-primary-foreground" };
  if (card.status === "arrived") return { text: "At clinic", tone: "bg-success/10 text-success" };
  return { text: "Booked", tone: "bg-muted text-muted-foreground" };
}

/** The picked doctor: who they are, who is in the room, and the line outside. */
export function DoctorFocus({
  row,
  loading,
  canWalkIn,
  walkInHref,
  onOpenQueue,
  onOpenDesk,
}: {
  row: LaneRow | null;
  loading: boolean;
  canWalkIn: boolean;
  walkInHref: string;
  onOpenQueue: () => void;
  onOpenDesk: () => void;
}) {
  if (loading) {
    return (
      <Panel className="space-y-4">
        <Skeleton className="mx-auto size-24 rounded-3xl" />
        <Skeleton className="mx-auto h-5 w-40" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </Panel>
    );
  }
  if (!row) {
    return (
      <Panel>
        <EmptyNote icon={UserRound} title="Pick a doctor" hint="Their room and today's line show here." />
      </Panel>
    );
  }
  const { doctor } = row;
  const line = row.line.filter((card) => card.id !== row.serving?.id);
  return (
    <Panel className="flex flex-col gap-5">
      <PanelHead title="Doctor profile" icon={UserRound} />
      <div className="flex flex-col items-center text-center">
        <Initials name={doctor.name} photoUrl={doctor.photoUrl} size="lg" />
        <p className="mt-3 text-lg font-semibold tracking-[-0.01em]">{doctor.name}</p>
        <p className="text-sm text-muted-foreground">
          {[doctor.specialty, doctor.qualification].filter(Boolean).join(" · ") || "Doctor"}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 border-y border-border/70 py-4 sm:grid-cols-2">
        <InfoRow icon={DoorOpen} label="In the room" value={row.serving ? `#${row.serving.tokenNo} · ${row.serving.patientName}` : "Free"} />
        <InfoRow icon={Hourglass} label="Waiting" value={`${row.waiting} patient${row.waiting === 1 ? "" : "s"}`} />
        <InfoRow icon={Clock3} label="Running" value={row.paused ? "Paused" : row.delay > 0 ? `${row.delay} min late` : "On time"} />
        <InfoRow icon={ListOrdered} label="Done today" value={row.done} />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={onOpenQueue}>
          Open queue
        </Button>
        {canWalkIn ? (
          <Link href={walkInHref} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-brand hover:opacity-90">
            <Plus className="size-4" />
            Walk-in
          </Link>
        ) : (
          <Button type="button" className="h-11 rounded-xl" onClick={onOpenDesk}>
            Doctor desk
          </Button>
        )}
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[15px] font-semibold">Today&apos;s line</p>
          {row.paused ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning">
              <PauseCircle className="size-3.5" /> Paused
            </span>
          ) : null}
        </div>
        {!row.serving && line.length === 0 ? (
          <p className="rounded-2xl bg-muted/50 px-4 py-6 text-center text-sm text-muted-foreground">Nobody waiting for {doctor.name}.</p>
        ) : (
          <ul className="divide-y divide-border/70">
            {[...(row.serving ? [row.serving] : []), ...line].slice(0, 6).map((card) => {
              const isServing = card.id === row.serving?.id;
              const stage = stageLabel(card, isServing);
              return (
                <li key={card.id} className="flex items-center gap-3 py-3">
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold tabular-nums", isServing ? "bg-primary text-primary-foreground" : "bg-muted text-foreground")}>
                    #{card.tokenNo}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{card.patientName}</p>
                    <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                      {card.source === "whatsapp" ? <MessageCircle className="size-3 text-success" /> : null}
                      {[card.timeSlot?.split(" - ")[0], card.waitLabel ? `wait ${card.waitLabel}` : null].filter(Boolean).join(" · ") || "In queue order"}
                    </p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", stage.tone)}>{stage.text}</span>
                </li>
              );
            })}
          </ul>
        )}
        {line.length > 5 ? (
          <button type="button" onClick={onOpenQueue} className="mt-2 text-xs font-semibold text-primary hover:underline">
            See all {line.length + (row.serving ? 1 : 0)} in the queue
          </button>
        ) : null}
      </div>
    </Panel>
  );
}

/** The last 7 days: visits booked vs patients seen, as soft grouped bars. Owner only. */
export function PatientOverview({ today, enabled }: { today: string; enabled: boolean }) {
  const from = addDays(today, -6);
  const summary = useQuery({ ...reportSummaryQuery(from, today, enabled), staleTime: 5 * 60_000, retry: false });
  const days = useMemo(() => {
    const byDate = new Map((summary.data?.days ?? []).map((day) => [day.date, day]));
    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(from, index);
      const row = byDate.get(date);
      const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" });
      return { date, weekday, visits: row?.visits ?? 0, done: row?.done ?? 0 };
    });
  }, [summary.data?.days, from]);
  const [hover, setHover] = useState<number | null>(null);
  if (!enabled || summary.isError) return null;
  const max = Math.max(4, ...days.map((day) => day.visits));
  const step = max <= 10 ? 2 : max <= 50 ? 10 : Math.ceil(max / 5 / 10) * 10;
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, index) => top - index * step);
  const shown = hover ?? days.length - 1;
  return (
    <Panel className="flex flex-col gap-4">
      <PanelHead
        icon={BarChart3}
        title="Patient overview"
        hint="Last 7 days"
        action={
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-primary/25" /> Booked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-primary" /> Seen
            </span>
          </div>
        }
      />
      {summary.isPending ? (
        <Skeleton className="h-56 w-full rounded-2xl" />
      ) : (
        <div className="relative">
          <div className="absolute top-0 right-0 z-10 rounded-xl border border-border/70 bg-card px-3 py-2 text-xs shadow-card">
            <p className="font-semibold">{new Date(`${days[shown]!.date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}</p>
            <p className="mt-1 flex justify-between gap-4 text-muted-foreground">
              Booked <b className="text-foreground tabular-nums">{days[shown]!.visits}</b>
            </p>
            <p className="flex justify-between gap-4 text-muted-foreground">
              Seen <b className="text-primary tabular-nums">{days[shown]!.done}</b>
            </p>
          </div>
          <div className="grid grid-cols-[2rem_1fr] gap-2 pt-14">
            <div className="flex h-44 flex-col justify-between text-right text-[11px] text-muted-foreground tabular-nums">
              {ticks.map((tick) => (
                <span key={tick} className="leading-none">
                  {tick}
                </span>
              ))}
            </div>
            <div className="relative h-44">
              <div className="absolute inset-0 flex flex-col justify-between">
                {ticks.map((tick) => (
                  <span key={tick} className="border-t border-dashed border-border/80" />
                ))}
              </div>
              <div className="relative flex h-full items-end justify-between gap-2">
                {days.map((day, index) => (
                  <button
                    key={day.date}
                    type="button"
                    onMouseEnter={() => setHover(index)}
                    onFocus={() => setHover(index)}
                    onMouseLeave={() => setHover(null)}
                    aria-label={`${day.weekday}: ${day.visits} booked, ${day.done} seen`}
                    className="flex h-full flex-1 items-end justify-center gap-1"
                  >
                    <span className={cn("w-full max-w-4 rounded-t-md transition-colors", index === shown ? "bg-primary/35" : "bg-primary/15")} style={{ height: `${(day.visits / top) * 100}%` }} />
                    <span className={cn("w-full max-w-4 rounded-t-md transition-colors", index === shown ? "bg-primary" : "bg-primary/60")} style={{ height: `${(day.done / top) * 100}%` }} />
                  </button>
                ))}
              </div>
            </div>
            <span />
            <div className="flex justify-between gap-2 text-center text-xs text-muted-foreground">
              {days.map((day, index) => (
                <span key={day.date} className={cn("flex-1", index === shown && "font-semibold text-foreground")}>
                  {day.weekday}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
