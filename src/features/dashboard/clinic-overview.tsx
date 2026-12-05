"use client";

import type { QueueCard } from "@/api/queue/queue.api";
import { reportSummaryQuery } from "@/api/reports/reports.api";
import { Skeleton } from "@/components/ui/skeleton";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  CalendarPlus,
  CheckCircle2,
  Hourglass,
  IndianRupee,
  LayoutList,
  MessageCircle,
  QrCode,
  Stethoscope,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState, type ComponentType, type ReactNode } from "react";
import { AreaChart } from "@/components/ui/area-chart";

/**
 * The clinic's day as one even board: four numbers across the top, then the charts, then the
 * people. Every card in a row has the same height, so the board reads like a printed day sheet.
 */

export type DoctorRow = {
  doctor: { id: string; name: string; specialty?: string | null };
  waiting: number;
  serving: QueueCard | null;
  done: number;
  delay: number;
  paused: boolean;
  line: QueueCard[];
};

type Lane = { doctor: { id: string; name: string }; nowServing: QueueCard | null; waiting: QueueCard[]; done: QueueCard[] };

const rupees = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const initials = (name: string) =>
  name
    .replace(/^dr\.?\s*/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
const minutesText = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`);

/** The card every page uses. */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("min-w-0 rounded-[20px] bg-card p-5 ring-1 ring-border/60 sm:p-6", className)}>{children}</section>;
}

/** A dashboard card: tighter padding, and it fills its grid cell so a row lines up. */
export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <Card className={cn("flex h-full flex-col p-4 sm:p-5", className)}>{children}</Card>;
}

export function CardTitle({ title, hint, action }: { title: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-8 items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-foreground">{title}</h2>
        {hint ? <p className="mt-0.5 truncate text-[12px] text-muted-foreground">{hint}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Toggle<T extends string>({ value, options, onChange }: { value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void }) {
  return (
    <div className="inline-flex rounded-lg bg-muted p-0.5 text-[11.5px] font-medium">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn("rounded-md px-2 py-1 transition-colors", value === option.value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: Array<{ label: string; className: string }> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <i className={cn("size-2 rounded-full", item.className)} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

/** Money for the day from the visit cards: paid fees, and fees still to collect. */
export function moneyToday(lanes: Lane[]) {
  let collected = 0;
  let pending = 0;
  for (const lane of lanes) {
    for (const card of [lane.nowServing, ...lane.waiting, ...lane.done]) {
      if (!card || card.status === "cancelled" || card.status === "no_show") continue;
      const fee = card.consultationFee ?? 0;
      if (card.paymentStatus === "paid") collected += fee;
      else if (card.paymentStatus === "pending" && card.status === "done") pending += fee;
    }
  }
  return { collected, pending };
}

// --- The day in four numbers, on one card -------------------------------------------------------------

function Stat({
  label,
  value,
  note,
  icon: Icon,
  tint,
  tone,
  percent,
}: {
  label: string;
  value: string;
  note: ReactNode;
  icon: ComponentType<{ className?: string }>;
  tint: string;
  tone?: "good" | "warn";
  /** A thin ring around the icon: how full this number is (seen of today, say). */
  percent?: number;
}) {
  const size = 40;
  const radius = 17;
  const length = 2 * Math.PI * radius;
  return (
    <div className="flex min-w-0 items-center gap-3 px-4 py-3.5 sm:px-5">
      <span className="relative grid size-10 shrink-0 place-items-center">
        {percent != null ? (
          <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
            <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={3} className="stroke-muted" />
            <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={3} strokeLinecap="round" strokeDasharray={`${(Math.min(100, percent) / 100) * length} ${length}`} className="stroke-success" />
          </svg>
        ) : null}
        <span className={cn("grid place-items-center rounded-full", percent != null ? "size-7" : "size-10 rounded-xl", tint)}>
          <Icon className={percent != null ? "size-3.5" : "size-[18px]"} />
        </span>
      </span>
      <div className="min-w-0">
        <p className="truncate text-[12px] text-muted-foreground">{label}</p>
        <p className="truncate text-[22px] leading-tight font-semibold tracking-[-0.02em] tabular-nums text-foreground">{value}</p>
        <p className={cn("truncate text-[11.5px]", tone === "good" ? "text-success" : tone === "warn" ? "text-warning" : "text-muted-foreground")}>{note}</p>
      </div>
    </div>
  );
}

export function DashboardStats({
  total,
  waiting,
  whatsappWaiting,
  walkinWaiting,
  done,
  completionRate,
  money,
  showMoney,
  avgConsultMinutes,
  loading,
}: {
  total: number;
  waiting: number;
  whatsappWaiting: number;
  walkinWaiting: number;
  done: number;
  completionRate: number;
  money: { collected: number; pending: number };
  showMoney: boolean;
  avgConsultMinutes: number;
  loading: boolean;
}) {
  const dash = (value: string) => (loading ? "—" : value);
  return (
    // Hairlines between the four come from the gap showing the border colour behind them.
    <Card className="grid shrink-0 grid-cols-2 gap-px overflow-hidden bg-border/60 p-0 sm:p-0 lg:grid-cols-4 [&>*]:bg-card">
      <Stat label="Patients today" value={dash(String(total))} icon={Users} tint="bg-primary/10 text-primary" note={total ? `${done} seen · ${waiting} waiting` : "No visits yet"} />
      <Stat
        label="Waiting now"
        value={dash(String(waiting))}
        icon={Hourglass}
        tint="bg-chart-4/15 text-chart-4"
        tone={waiting ? "warn" : "good"}
        note={waiting ? `${whatsappWaiting} WhatsApp · ${walkinWaiting} walk-in · ~${minutesText(waiting * avgConsultMinutes)}` : "Lobby is clear"}
      />
      <Stat label="Seen today" value={dash(String(done))} icon={CheckCircle2} tint="bg-success/10 text-success" tone="good" percent={total ? completionRate : 0} note={total ? `${completionRate}% of today's patients` : "Nobody seen yet"} />
      {showMoney ? (
        <Stat
          label="Collected today"
          value={dash(rupees(money.collected))}
          icon={IndianRupee}
          tint="bg-chart-3/12 text-chart-3"
          tone={money.pending ? "warn" : "good"}
          note={money.pending ? `${rupees(money.pending)} still to collect` : "Nothing pending"}
        />
      ) : (
        <Stat label="Per patient" value={`${avgConsultMinutes} min`} icon={Stethoscope} tint="bg-chart-3/12 text-chart-3" note="Average consultation" />
      )}
    </Card>
  );
}

// --- Patients chart -------------------------------------------------------------------------------------

export function PatientsChartCard({ rows, owner, today, loading }: { rows: DoctorRow[]; owner: boolean; today: string; loading: boolean }) {
  const [view, setView] = useState<"today" | "week">("today");
  const week = useQuery({ ...reportSummaryQuery(addDays(today, -6), today, owner && view === "week"), staleTime: 5 * 60_000, retry: false });
  const days = week.data?.days ?? [];
  const weekVisits = days.reduce((sum, day) => sum + day.visits, 0);
  const todayTotal = rows.reduce((sum, row) => sum + row.done + row.waiting + (row.serving ? 1 : 0), 0);
  const widest = Math.max(1, ...rows.map((row) => row.done + row.waiting + (row.serving ? 1 : 0)));

  return (
    <Panel>
      <CardTitle
        title={view === "today" ? "Patients by doctor" : "Last 7 days"}
        hint={view === "today" ? `${todayTotal} today across ${rows.length} ${rows.length === 1 ? "doctor" : "doctors"}` : `${weekVisits} visits this week`}
        action={
          owner ? (
            <Toggle
              value={view}
              onChange={setView}
              options={[
                { value: "today", label: "Today" },
                { value: "week", label: "7 days" },
              ]}
            />
          ) : null
        }
      />
      <div className="mt-3">
        <Legend
          items={
            view === "today"
              ? [
                  { label: "Seen", className: "bg-primary" },
                  { label: "With doctor", className: "bg-chart-3" },
                  { label: "Waiting", className: "bg-chart-4" },
                ]
              : [
                  { label: "Visits", className: "bg-primary" },
                  { label: "Seen", className: "bg-chart-3" },
                ]
          }
        />
      </div>

      <div className="mt-4 flex-1">
        {loading || (view === "week" && week.isPending) ? (
          <Skeleton className="h-44 w-full rounded-xl" />
        ) : view === "week" ? (
          days.length ? (
            <AreaChart
              height={190}
              labels={days.map((day) => new Date(`${day.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }))}
              series={[
                { name: "Visits", values: days.map((day) => day.visits), stroke: "var(--primary)", fill: true },
                { name: "Seen", values: days.map((day) => day.done), stroke: "var(--chart-3)" },
              ]}
            />
          ) : (
            <p className="grid h-44 place-items-center text-[13px] text-muted-foreground">No visits in the last 7 days.</p>
          )
        ) : rows.length === 0 ? (
          <p className="grid h-44 place-items-center text-[13px] text-muted-foreground">No doctors on duty today.</p>
        ) : (
          <ul className="space-y-3.5" aria-label="Patients by doctor today">
            {rows.map((row) => {
              const parts = [
                { label: "Seen", value: row.done, className: "bg-primary" },
                { label: "With doctor", value: row.serving ? 1 : 0, className: "bg-chart-3" },
                { label: "Waiting", value: row.waiting, className: "bg-chart-4" },
              ];
              const sum = parts.reduce((total, part) => total + part.value, 0);
              return (
                <li key={row.doctor.id} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2rem] items-center gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-[10px] font-semibold text-foreground/70">{initials(row.doctor.name)}</span>
                    <span className="truncate text-[12.5px] font-medium text-foreground/85">{row.doctor.name.replace(/^dr\.?\s*/i, "Dr ")}</span>
                  </span>
                  <span className="relative h-3 rounded-full bg-muted/70">
                    <span className="absolute inset-y-0 left-0 flex gap-[3px]" style={{ width: `${(sum / widest) * 100}%` }}>
                      {parts
                        .filter((part) => part.value > 0)
                        .map((part) => (
                          <span key={part.label} title={`${part.label}: ${part.value}`} className={cn("h-full rounded-full", part.className)} style={{ flexGrow: part.value }} />
                        ))}
                    </span>
                  </span>
                  <span className="text-right text-[13px] font-semibold tabular-nums">{sum}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Panel>
  );
}

// --- Turn-up ring -----------------------------------------------------------------------------------------

function Ring({ percent, size = 112, stroke = 10, className }: { percent: number; size?: number; stroke?: number; className?: string }) {
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-muted" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${(Math.min(100, percent) / 100) * length} ${length}`}
        className={cn("transition-[stroke-dasharray] duration-500", className ?? "stroke-primary")}
      />
    </svg>
  );
}

export function TurnUpCard({ lanes }: { lanes: Lane[] }) {
  let booked = 0;
  let missed = 0;
  let seen = 0;
  for (const lane of lanes) {
    for (const card of [lane.nowServing, ...lane.waiting, ...lane.done]) {
      if (!card || card.status === "cancelled") continue;
      booked += 1;
      if (card.status === "no_show") missed += 1;
      if (card.status === "done") seen += 1;
    }
  }
  const came = booked - missed;
  const percent = booked ? Math.round((came / booked) * 100) : 0;
  return (
    <Panel>
      <CardTitle title="Turn-up" hint="Booked patients who came" />
      <div className="relative mx-auto my-4 grid place-items-center">
        <Ring percent={percent} className={percent >= 80 || !booked ? "stroke-primary" : "stroke-chart-4"} />
        <div className="absolute text-center">
          <p className="text-[22px] leading-none font-semibold tabular-nums">{booked ? `${percent}%` : "—"}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">came</p>
        </div>
      </div>
      <dl className="mt-auto grid grid-cols-3 divide-x divide-border/70 rounded-xl bg-muted/50 py-2 text-center">
        {[
          ["Booked", booked],
          ["Seen", seen],
          ["Missed", missed],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-[11px] text-muted-foreground">{label}</dt>
            <dd className={cn("text-[15px] font-semibold tabular-nums", label === "Missed" && Number(value) > 0 && "text-destructive")}>{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

// --- Visit mix donut ----------------------------------------------------------------------------------------

export function VisitMixCard({ lanes }: { lanes: Lane[] }) {
  const counts = { whatsapp: 0, walkin: 0, web: 0 };
  for (const lane of lanes) {
    for (const card of [lane.nowServing, ...lane.waiting, ...lane.done]) {
      if (!card || card.status === "cancelled") continue;
      counts[card.source] += 1;
    }
  }
  const total = counts.whatsapp + counts.walkin + counts.web;
  const parts = [
    { key: "whatsapp", label: "WhatsApp", value: counts.whatsapp, dot: "bg-success", stroke: "stroke-success" },
    { key: "walkin", label: "Walk-in", value: counts.walkin, dot: "bg-chart-4", stroke: "stroke-chart-4" },
    { key: "web", label: "QR / online", value: counts.web, dot: "bg-chart-3", stroke: "stroke-chart-3" },
  ];
  const pct = (value: number) => (total ? Math.round((value / total) * 100) : 0);
  const size = 112;
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const gap = parts.filter((part) => part.value > 0).length > 1 ? 3 : 0;
  let offset = 0;
  return (
    <Panel>
      <CardTitle title="Visit mix" hint="How patients booked today" />
      <div className="relative mx-auto my-4 grid place-items-center">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-muted" />
          {parts.map((part) => {
            if (!part.value) return null;
            const dash = Math.max(0, (part.value / total) * length - gap);
            const circle = (
              <circle key={part.key} cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} strokeDasharray={`${dash} ${length}`} strokeDashoffset={-offset} className={part.stroke} />
            );
            offset += (part.value / total) * length;
            return circle;
          })}
        </svg>
        <div className="absolute text-center">
          <p className="text-[22px] leading-none font-semibold tabular-nums">{total}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">visits</p>
        </div>
      </div>
      <ul className="mt-auto space-y-1.5">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-2 text-[12.5px]">
            <i className={cn("size-2 rounded-full", part.dot)} />
            <span className="flex-1 text-foreground/85">{part.label}</span>
            <span className="tabular-nums text-muted-foreground">{part.value}</span>
            <span className="w-9 text-right font-medium tabular-nums">{pct(part.value)}%</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// --- Bookings today: turn-up and where they came from, in one card ----------------------------------------------

export function BookingsTodayCard({ lanes }: { lanes: Lane[] }) {
  let booked = 0;
  let missed = 0;
  let seen = 0;
  const from = { whatsapp: 0, walkin: 0, web: 0 };
  for (const lane of lanes) {
    for (const card of [lane.nowServing, ...lane.waiting, ...lane.done]) {
      if (!card || card.status === "cancelled") continue;
      booked += 1;
      from[card.source] += 1;
      if (card.status === "no_show") missed += 1;
      if (card.status === "done") seen += 1;
    }
  }
  const came = booked - missed;
  const percent = booked ? Math.round((came / booked) * 100) : 0;
  const sources = [
    { key: "whatsapp", label: "WhatsApp", value: from.whatsapp, bar: "bg-success" },
    { key: "walkin", label: "Walk-in", value: from.walkin, bar: "bg-chart-4" },
    { key: "web", label: "QR / online", value: from.web, bar: "bg-chart-3" },
  ];
  return (
    <Panel>
      <CardTitle title="Bookings today" hint="Who came, and how they booked" />
      <div className="mt-4 flex items-center gap-4">
        <div className="relative grid shrink-0 place-items-center">
          <Ring percent={percent} size={92} stroke={9} className={percent >= 80 || !booked ? "stroke-primary" : "stroke-chart-4"} />
          <div className="absolute text-center">
            <p className="text-[19px] leading-none font-semibold tabular-nums">{booked ? `${percent}%` : "—"}</p>
            <p className="mt-0.5 text-[10.5px] text-muted-foreground">came</p>
          </div>
        </div>
        <dl className="grid flex-1 grid-cols-3 gap-2 text-center">
          {[
            ["Booked", booked],
            ["Seen", seen],
            ["Missed", missed],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-muted/50 py-2">
              <dt className="text-[11px] text-muted-foreground">{label}</dt>
              <dd className={cn("text-[16px] font-semibold tabular-nums", label === "Missed" && Number(value) > 0 && "text-destructive")}>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <ul className="mt-auto space-y-2.5 pt-5">
        {sources.map((source) => (
          <li key={source.key}>
            <div className="flex items-baseline justify-between text-[12.5px]">
              <span className="text-foreground/85">{source.label}</span>
              <span className="tabular-nums text-muted-foreground">
                <span className="font-semibold text-foreground">{source.value}</span> · {booked ? Math.round((source.value / booked) * 100) : 0}%
              </span>
            </div>
            <span className="mt-1 block h-1.5 rounded-full bg-muted">
              <span className={cn("block h-full rounded-full", source.bar)} style={{ width: `${booked ? (source.value / booked) * 100 : 0}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// --- Doctors --------------------------------------------------------------------------------------------------

export function DoctorsProgressCard({ rows, onOpenQueue }: { rows: DoctorRow[]; onOpenQueue: (doctorId?: string) => void }) {
  return (
    <Panel>
      <CardTitle
        title="Doctors"
        hint={`${rows.length} on duty today`}
        action={
          <button type="button" onClick={() => onOpenQueue()} className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] font-medium ring-1 ring-border hover:bg-muted">
            Queue
            <ArrowUpRight className="size-3.5" />
          </button>
        }
      />
      <div className="mt-3 hidden grid-cols-[minmax(0,1fr)_7rem_4rem] gap-3 border-b border-border/60 pb-1.5 text-[11px] font-medium text-muted-foreground sm:grid">
        <span>Doctor</span>
        <span>Seen</span>
        <span className="text-right">Waiting</span>
      </div>
      <ul className="divide-y divide-border/50">
        {rows.length === 0 ? <li className="py-8 text-center text-[13px] text-muted-foreground">No doctor on duty.</li> : null}
        {rows.map((row) => {
          const total = row.done + row.waiting + (row.serving ? 1 : 0);
          const percent = total ? Math.round((row.done / total) * 100) : 0;
          const status = row.paused ? "Paused" : row.serving ? `With #${row.serving.tokenNo}` : "Room free";
          return (
            <li key={row.doctor.id}>
              <button type="button" onClick={() => onOpenQueue(row.doctor.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-left sm:grid-cols-[minmax(0,1fr)_7rem_4rem]">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="relative grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-[11.5px] font-semibold text-foreground/75">
                    {initials(row.doctor.name)}
                    <span className={cn("absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-card", row.paused ? "bg-muted-foreground" : row.serving ? "bg-chart-3" : "bg-success")} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium text-foreground">{row.doctor.name}</span>
                    <span className={cn("block truncate text-[11.5px]", row.delay > 0 ? "text-warning" : "text-muted-foreground")}>
                      {status}
                      {row.delay > 0 ? ` · ${row.delay} min behind` : ""}
                    </span>
                  </span>
                </span>
                <span className="hidden items-center gap-2 sm:flex">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <span className={cn("block h-full rounded-full", row.delay > 0 ? "bg-chart-4" : "bg-primary")} style={{ width: `${Math.max(percent, row.done ? 6 : 0)}%` }} />
                  </span>
                  <span className="w-9 text-right text-[12px] tabular-nums">
                    {row.done}
                    <span className="text-muted-foreground">/{total}</span>
                  </span>
                </span>
                <span className="text-right text-[13px] font-semibold tabular-nums">
                  <span className="text-[11px] font-normal text-muted-foreground sm:hidden">
                    {row.done}/{total} seen ·{" "}
                  </span>
                  {row.waiting}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// --- Up next and recent ------------------------------------------------------------------------------------------

const STATUS: Record<string, { label: string; className: string }> = {
  waiting: { label: "Waiting", className: "bg-chart-4/12 text-chart-4" },
  serving: { label: "With doctor", className: "bg-chart-3/12 text-chart-3" },
  done: { label: "Seen", className: "bg-success/10 text-success" },
  no_show: { label: "Missed", className: "bg-destructive/10 text-destructive" },
  cancelled: { label: "Cancelled", className: "bg-muted text-muted-foreground" },
};

export function PatientFlowCard({ lanes, onOpenQueue, className }: { lanes: Lane[]; onOpenQueue: (doctorId?: string) => void; className?: string }) {
  const [view, setView] = useState<"next" | "recent">("next");
  const next = lanes
    .flatMap((lane) => [
      ...(lane.nowServing ? [{ card: lane.nowServing, doctor: lane.doctor, stage: "serving" as const }] : []),
      ...lane.waiting.map((card) => ({ card, doctor: lane.doctor, stage: "waiting" as const })),
    ])
    .sort((a, b) => (a.stage === b.stage ? a.card.tokenNo - b.card.tokenNo : a.stage === "serving" ? -1 : 1));
  const recent = lanes
    .flatMap((lane) => lane.done.map((card) => ({ card, doctor: lane.doctor, stage: (card.status === "no_show" ? "no_show" : card.status === "cancelled" ? "cancelled" : "done") as keyof typeof STATUS })))
    .reverse();
  const list = (view === "next" ? next : recent).slice(0, 5);
  return (
    <Panel className={className}>
      <CardTitle
        title="Patients"
        hint={view === "next" ? `${next.length} in the line` : `${recent.length} finished`}
        action={
          <Toggle
            value={view}
            onChange={setView}
            options={[
              { value: "next", label: "Up next" },
              { value: "recent", label: "Recent" },
            ]}
          />
        }
      />
      <ul className="mt-2 flex-1 divide-y divide-border/50">
        {list.length === 0 ? <li className="py-8 text-center text-[13px] text-muted-foreground">{view === "next" ? "Nobody waiting." : "No visits finished yet."}</li> : null}
        {list.map(({ card, doctor, stage }) => {
          const status = STATUS[stage] ?? STATUS.waiting!;
          const fee = card.consultationFee ?? 0;
          return (
            <li key={card.id}>
              <button type="button" onClick={() => onOpenQueue(doctor.id)} className="flex w-full items-center gap-2.5 py-2 text-left">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-[11.5px] font-semibold text-foreground/80 tabular-nums">#{card.tokenNo}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 truncate text-[13px] font-medium text-foreground">
                    <span className="truncate">{card.patientName}</span>
                    {card.source === "whatsapp" ? <MessageCircle className="size-3 shrink-0 text-success" /> : null}
                  </span>
                  <span className="block truncate text-[11.5px] text-muted-foreground">{doctor.name}</span>
                </span>
                {view === "next" ? (
                  <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium", status.className)}>{status.label}</span>
                ) : (
                  <span className="shrink-0 text-right">
                    <span className="block text-[12.5px] font-medium tabular-nums">{fee ? rupees(fee) : "—"}</span>
                    <span className={cn("block text-[11px]", card.paymentStatus === "paid" ? "text-success" : card.paymentStatus === "free" ? "text-muted-foreground" : "text-warning")}>
                      {stage === "done" ? (card.paymentStatus === "paid" ? "Paid" : card.paymentStatus === "free" ? "Free" : "Pending") : status.label}
                    </span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// --- Quick actions ---------------------------------------------------------------------------------------------------

export function FrontDeskCard({ desk, walkInHref, onOpenQueue }: { desk: boolean; walkInHref: string; onOpenQueue: (doctorId?: string) => void }) {
  const actions = [
    ...(desk ? [{ label: "Walk-in", icon: UserPlus, href: walkInHref, tint: "bg-primary/10 text-primary" }] : []),
    { label: "Book", icon: CalendarPlus, href: "/app/appointments", tint: "bg-chart-3/12 text-chart-3" },
    { label: "Queue", icon: LayoutList, onClick: () => onOpenQueue(), tint: "bg-chart-4/15 text-chart-4" },
    { label: "Patients", icon: Users, href: "/app/patients", tint: "bg-success/10 text-success" },
    { label: "Doctor desk", icon: Stethoscope, href: "/app/doctor", tint: "bg-primary/10 text-primary" },
    ...(desk ? [{ label: "Booking QR", icon: QrCode, href: "/app/settings#booking", tint: "bg-muted text-foreground/75" }] : []),
  ].slice(0, 6);
  return (
    <Panel>
      <CardTitle title="Front desk" hint="Quick actions" />
      <div className="mt-3 grid grid-cols-3 content-start gap-2">
        {actions.map((action) => {
          const body = (
            <>
              <span className={cn("grid size-9 place-items-center rounded-xl", action.tint)}>
                <action.icon className="size-[18px]" />
              </span>
              <span className="mt-1.5 w-full truncate text-center text-[11.5px] font-medium text-foreground/80">{action.label}</span>
            </>
          );
          const className = "flex min-w-0 flex-col items-center justify-center rounded-xl px-1 py-2.5 ring-1 ring-border/70 transition-colors hover:bg-muted/60";
          return "href" in action && action.href ? (
            <Link key={action.label} href={action.href} className={className}>
              {body}
            </Link>
          ) : (
            <button key={action.label} type="button" onClick={"onClick" in action ? action.onClick : undefined} className={className}>
              {body}
            </button>
          );
        })}
      </div>
    </Panel>
  );
}
