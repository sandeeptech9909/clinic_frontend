"use client";

import type { QueueCard } from "@/api/queue/queue.api";
import { reportSummaryQuery } from "@/api/reports/reports.api";
import { Skeleton } from "@/components/ui/skeleton";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CalendarPlus, ChevronRight, LayoutList, MessageCircle, QrCode, Stethoscope, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";

/**
 * The clinic's day at a glance, laid out as one board: patients today with a bar per doctor,
 * the money, quick actions, how the day is going, where patients came from, and who is next.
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
const firstName = (name: string) => name.replace(/^dr\.?\s*/i, "").split(" ")[0] ?? name;
const initials = (name: string) =>
  name
    .replace(/^dr\.?\s*/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");

/** Diagonal lines over a filled bar, so colour is not the only thing telling the parts apart. */
const hatch = "bg-[repeating-linear-gradient(135deg,transparent_0_5px,rgb(255_255_255/0.22)_5px_7px)]";

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("min-w-0 rounded-[20px] bg-card p-5 ring-1 ring-border/60 sm:p-6", className)}>{children}</section>;
}

function CardTitle({ title, hint, action }: { title: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="truncate text-[17px] font-semibold tracking-[-0.02em] text-foreground">{title}</h2>
        {hint ? <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{hint}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

function Legend({ items }: { items: Array<{ label: string; className: string }> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted-foreground">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <i className={cn("size-2.5 rounded-[3px]", item.className)} />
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

// --- Patients today ------------------------------------------------------------------------------

export function PatientsTodayCard({
  rows,
  total,
  waiting,
  whatsappWaiting,
  walkinWaiting,
  done,
  completionRate,
  money,
  showMoney,
  owner,
  today,
  loading,
}: {
  rows: DoctorRow[];
  total: number;
  waiting: number;
  whatsappWaiting: number;
  walkinWaiting: number;
  done: number;
  completionRate: number;
  money: { collected: number; pending: number };
  showMoney: boolean;
  owner: boolean;
  today: string;
  loading: boolean;
}) {
  const [view, setView] = useState<"today" | "week">("today");
  const week = useQuery({ ...reportSummaryQuery(addDays(today, -6), today, owner && view === "week"), staleTime: 5 * 60_000, retry: false });
  const bars =
    view === "today"
      ? rows.map((row) => ({
          key: row.doctor.id,
          label: firstName(row.doctor.name),
          parts: [
            { value: row.done, className: "bg-primary" },
            { value: row.serving ? 1 : 0, className: "bg-chart-3" },
            { value: row.waiting, className: "bg-chart-4" },
          ],
        }))
      : (week.data?.days ?? []).map((day) => ({
          key: day.date,
          label: new Date(`${day.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }),
          parts: [
            { value: day.done, className: "bg-primary" },
            { value: 0, className: "bg-chart-3" },
            { value: Math.max(0, day.visits - day.done), className: "bg-chart-4" },
          ],
        }));
  const peak = Math.max(4, ...bars.map((bar) => bar.parts.reduce((sum, part) => sum + part.value, 0)));
  const ticks = [peak, Math.round(peak / 2), 0];

  return (
    <Card className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_13rem] lg:gap-8">
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[40px] leading-none font-semibold tracking-[-0.04em] tabular-nums text-foreground sm:text-[44px]">{loading ? "—" : total}</p>
            <p className="mt-2 text-[13px] text-muted-foreground">Patients today</p>
          </div>
          <div className="flex flex-col items-end gap-3">
            {owner ? (
              <div className="inline-flex rounded-lg border border-border/80 p-0.5 text-[12px] font-medium">
                {(["today", "week"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setView(value)}
                    className={cn("rounded-md px-2.5 py-1 transition-colors", view === value ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}
                  >
                    {value === "today" ? "By doctor" : "7 days"}
                  </button>
                ))}
              </div>
            ) : null}
            <Legend
              items={[
                { label: view === "today" ? "Seen" : "Seen", className: "bg-primary" },
                ...(view === "today" ? [{ label: "With doctor", className: "bg-chart-3" }] : []),
                { label: view === "today" ? "Waiting" : "Booked, not seen", className: "bg-chart-4" },
              ]}
            />
          </div>
        </div>

        <div className="mt-6 flex gap-3">
          <div className="flex h-48 flex-col justify-between pb-6 text-right text-[11px] text-muted-foreground tabular-nums" aria-hidden>
            {ticks.map((tick, index) => (
              <span key={`${tick}-${index}`}>{tick}</span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between" aria-hidden>
              {ticks.map((tick, index) => (
                <span key={`${tick}-${index}`} className="h-px bg-border/70" />
              ))}
            </div>
            {loading || (view === "week" && week.isPending) ? (
              <Skeleton className="h-48 w-full rounded-xl" />
            ) : bars.length === 0 ? (
              <p className="grid h-48 place-items-center text-sm text-muted-foreground">No doctors on duty today.</p>
            ) : (
              <div className="relative flex h-48 items-end gap-2 sm:gap-3" role="img" aria-label="Patients by doctor today">
                {bars.map((bar) => {
                  const sum = bar.parts.reduce((total, part) => total + part.value, 0);
                  return (
                    <div key={bar.key} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                      <div className="relative flex w-full max-w-14 flex-1 flex-col justify-end">
                        {/* The empty track keeps every column the same height, like a ruler. */}
                        <div className="absolute inset-0 rounded-lg bg-muted/70" />
                        <div className="relative flex flex-col-reverse gap-[3px] overflow-hidden rounded-lg" style={{ height: `${(sum / peak) * 100}%` }}>
                          {bar.parts
                            .filter((part) => part.value > 0)
                            .map((part, index) => (
                              <span key={index} className={cn("w-full rounded-[6px]", part.className, hatch)} style={{ flexGrow: part.value }} />
                            ))}
                        </div>
                        {sum > 0 ? (
                          <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 rounded-md bg-foreground px-1.5 py-0.5 text-[11px] font-semibold text-background tabular-nums group-hover:block">
                            {sum}
                          </span>
                        ) : null}
                      </div>
                      <span className="h-4 w-full truncate text-center text-[12px] text-muted-foreground">{bar.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-5 border-border/70 sm:grid-cols-3 lg:grid-cols-1 lg:content-between lg:border-l lg:pl-8">
        <Figure label="Waiting now" value={loading ? "—" : String(waiting)} note={waiting ? `${whatsappWaiting} WhatsApp · ${walkinWaiting} walk-in` : "Lobby is clear"} />
        <Figure label="Seen today" value={loading ? "—" : String(done)} note={total ? `${completionRate}% of today's patients` : "No visits yet"} tone="good" />
        {showMoney ? (
          <Figure label="Collected today" value={loading ? "—" : rupees(money.collected)} note={money.pending ? `${rupees(money.pending)} still to collect` : "Nothing pending"} tone={money.pending ? "warn" : "good"} />
        ) : null}
      </div>
    </Card>
  );
}

function Figure({ label, value, note, tone }: { label: string; value: string; note: string; tone?: "good" | "warn" }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="mt-1.5 truncate text-[28px] leading-tight font-semibold tracking-[-0.03em] tabular-nums text-foreground">{value}</p>
      <p className={cn("mt-1 truncate text-[12.5px]", tone === "good" ? "text-success" : tone === "warn" ? "text-warning" : "text-muted-foreground")}>{note}</p>
    </div>
  );
}

// --- Quick actions and doctors ---------------------------------------------------------------------

export function FrontDeskCard({
  rows,
  desk,
  walkInHref,
  onOpenQueue,
}: {
  rows: DoctorRow[];
  desk: boolean;
  walkInHref: string;
  onOpenQueue: (doctorId?: string) => void;
}) {
  const actions = [
    ...(desk ? [{ label: "Walk-in", icon: UserPlus, href: walkInHref }] : []),
    { label: "Book", icon: CalendarPlus, href: "/app/appointments" },
    { label: "Queue", icon: LayoutList, onClick: () => onOpenQueue() },
    { label: "Patients", icon: Users, href: "/app/patients" },
    ...(desk ? [{ label: "QR", icon: QrCode, href: "/app/settings#booking" }] : [{ label: "Desk", icon: Stethoscope, href: "/app/doctor" }]),
  ].slice(0, 5);
  return (
    <Card className="flex flex-col">
      <CardTitle title="Front desk" hint="Quick actions" />
      <div className="mt-5 grid grid-cols-5 gap-2">
        {actions.map((action) => {
          const body = (
            <>
              <span className="grid aspect-square w-full max-w-14 place-items-center rounded-2xl ring-1 ring-border transition-colors group-hover:bg-muted group-hover:ring-foreground/15">
                <action.icon className="size-5 text-foreground/80" strokeWidth={1.75} />
              </span>
              <span className="mt-2 truncate text-[12.5px] text-foreground/80">{action.label}</span>
            </>
          );
          return "href" in action && action.href ? (
            <Link key={action.label} href={action.href} className="group flex min-w-0 flex-col items-center">
              {body}
            </Link>
          ) : (
            <button key={action.label} type="button" onClick={"onClick" in action ? action.onClick : undefined} className="group flex min-w-0 flex-col items-center">
              {body}
            </button>
          );
        })}
      </div>

      <div className="mt-6 flex items-center justify-between">
        <p className="text-[14px] font-medium text-foreground">Doctors today</p>
        <span className="text-[12px] text-muted-foreground">{rows.length} on duty</span>
      </div>
      <div className="mt-3 flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none]">
        {rows.length === 0 ? <p className="text-[13px] text-muted-foreground">No doctor on duty.</p> : null}
        {rows.map((row) => {
          const busy = Boolean(row.serving);
          return (
            <button key={row.doctor.id} type="button" onClick={() => onOpenQueue(row.doctor.id)} className="group flex w-14 shrink-0 flex-col items-center" title={`${row.doctor.name}: ${row.waiting} waiting`}>
              <span className="relative grid size-12 place-items-center rounded-2xl bg-muted text-[14px] font-semibold text-foreground/80 transition-colors group-hover:bg-primary/10 group-hover:text-primary">
                {initials(row.doctor.name)}
                <span className={cn("absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-card", row.paused ? "bg-muted-foreground" : busy ? "bg-chart-3" : "bg-success")} />
              </span>
              <span className="mt-1.5 w-full truncate text-center text-[12px] text-foreground/80">{firstName(row.doctor.name)}</span>
              <span className="text-[11px] text-muted-foreground tabular-nums">{row.waiting} waiting</span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

// --- Day progress and a tip -------------------------------------------------------------------------

export function DayProgressCard({ done, total, avgConsultMinutes, waiting }: { done: number; total: number; avgConsultMinutes: number; waiting: number }) {
  const percent = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const minutesLeft = waiting * avgConsultMinutes;
  return (
    <Card>
      <CardTitle title="Today's progress" hint={`About ${avgConsultMinutes} min a patient`} />
      <div className="mt-6 h-9 overflow-hidden rounded-xl bg-muted">
        <div className={cn("h-full rounded-xl bg-primary transition-[width] duration-500", hatch)} style={{ width: `${Math.max(percent, done ? 4 : 0)}%` }} />
      </div>
      <div className="mt-2.5 flex justify-between text-[13px] tabular-nums">
        <span className="font-medium text-foreground">{done} seen</span>
        <span className="text-muted-foreground">{total} today</span>
      </div>
      <p className="mt-3 text-[12.5px] text-muted-foreground">
        {waiting ? `${waiting} still waiting · roughly ${minutesLeft >= 60 ? `${Math.floor(minutesLeft / 60)} h ${minutesLeft % 60} min` : `${minutesLeft} min`} of consultations left` : "Nobody waiting right now."}
      </p>
    </Card>
  );
}

export function TipCard({ owner }: { owner: boolean }) {
  const tip = owner
    ? { title: "Fill the morning before it starts", body: "Print the booking QR for your reception desk. Patients scan it, book in a minute, and get their token on WhatsApp.", href: "/app/settings#booking", cta: "Get the booking QR" }
    : { title: "Keep the lobby calm", body: "Patients get a WhatsApp alert when their turn is near, so they can wait outside instead of at the counter.", href: "/app/queue", cta: "Open the queue" };
  return (
    <Card className="relative overflow-hidden">
      <div className="relative z-10 max-w-[78%]">
        <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-foreground">{tip.title}</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">{tip.body}</p>
        <Link href={tip.href} className="mt-4 inline-flex items-center gap-1 text-[13.5px] font-medium text-foreground hover:text-primary">
          {tip.cta}
          <ChevronRight className="size-4" />
        </Link>
      </div>
      {/* A small block pattern in the brand colours, for the corner. */}
      <div className="pointer-events-none absolute -right-2 bottom-3 grid grid-cols-3 gap-1.5 opacity-90" aria-hidden>
        {["", "bg-primary/25", "bg-primary/40", "", "bg-chart-4/40", "bg-primary/30", "bg-primary/15", "bg-chart-4/25", "bg-primary/45"].map((tone, index) => (
          <span key={index} className={cn("size-7 rounded-md", tone || "bg-transparent", tone && hatch)} />
        ))}
      </div>
    </Card>
  );
}

// --- Where patients came from ---------------------------------------------------------------------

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
    { key: "whatsapp", label: "WhatsApp", value: counts.whatsapp, className: "bg-primary" },
    { key: "walkin", label: "Walk-in", value: counts.walkin, className: "bg-chart-4" },
    { key: "web", label: "QR / online", value: counts.web, className: "bg-chart-3" },
  ];
  const pct = (value: number) => (total ? Math.round((value / total) * 100) : 0);
  return (
    <Card className="flex flex-col">
      <CardTitle title="Visit mix" hint="How patients booked today" />
      <p className="mt-6 text-[34px] leading-none font-semibold tracking-[-0.04em] tabular-nums">{total}</p>
      <p className="mt-1.5 text-[13px] text-muted-foreground">visits</p>
      <div className="mt-5 flex h-7 gap-1 overflow-hidden rounded-lg">
        {total === 0 ? <span className="flex-1 rounded-lg bg-muted" /> : null}
        {parts
          .filter((part) => part.value > 0)
          .map((part) => (
            <span key={part.key} className={cn("rounded-md", part.className, hatch)} style={{ flexGrow: part.value }} title={`${part.label}: ${part.value}`} />
          ))}
      </div>
      <ul className="mt-5 space-y-2.5">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center gap-2.5 text-[13.5px]">
            <i className={cn("size-2.5 rounded-[3px]", part.className)} />
            <span className="flex-1 text-foreground/85">{part.label}</span>
            <span className="tabular-nums text-muted-foreground">{part.value}</span>
            <span className="w-10 text-right font-medium tabular-nums">{pct(part.value)}%</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// --- Turn-up gauge ----------------------------------------------------------------------------------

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
  const showed = booked - missed;
  const percent = booked ? Math.round((showed / booked) * 100) : 0;
  // A half ring of 10 segments; the filled ones are the share that turned up.
  const segments = 10;
  const filled = Math.round((percent / 100) * segments);
  const radius = 78;
  const cx = 100;
  const cy = 96;
  const arc = (index: number) => {
    const gap = 0.045;
    const start = Math.PI + (index / segments) * Math.PI + gap / 2;
    const end = Math.PI + ((index + 1) / segments) * Math.PI - gap / 2;
    const p = (angle: number, r: number) => `${cx + r * Math.cos(angle)} ${cy + r * Math.sin(angle)}`;
    return `M ${p(start, radius)} A ${radius} ${radius} 0 0 1 ${p(end, radius)}`;
  };
  return (
    <Card className="flex flex-col">
      <CardTitle title="Turn-up" hint="Patients who came today" />
      <p className="mt-6 text-[34px] leading-none font-semibold tracking-[-0.04em] tabular-nums">{showed}</p>
      <p className="mt-1.5 text-[13px] text-muted-foreground">of {booked} booked{missed ? ` · ${missed} missed` : ""}</p>
      <div className="relative mx-auto mt-4 w-full max-w-[240px]">
        <svg viewBox="0 0 200 110" className="w-full" aria-hidden>
          {Array.from({ length: segments }, (_, index) => (
            <path key={index} d={arc(index)} fill="none" strokeWidth={22} strokeLinecap="butt" className={index < filled ? "stroke-primary" : "stroke-muted"} />
          ))}
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <p className="text-[26px] leading-none font-semibold tabular-nums">{percent}%</p>
          <p className="mt-1 text-[12px] text-muted-foreground">turned up</p>
        </div>
      </div>
      <p className="mt-auto pt-4 text-[12.5px] text-muted-foreground">{seen} seen so far. A missed visit gets a WhatsApp to pick a new day.</p>
    </Card>
  );
}

// --- Per-doctor progress ----------------------------------------------------------------------------

export function DoctorsProgressCard({ rows, onOpenQueue }: { rows: DoctorRow[]; onOpenQueue: (doctorId?: string) => void }) {
  return (
    <Card>
      <CardTitle
        title="Doctors"
        hint="Seen of today's patients"
        action={
          <button type="button" onClick={() => onOpenQueue()} className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-medium ring-1 ring-border hover:bg-muted">
            Queue
            <ArrowUpRight className="size-3.5" />
          </button>
        }
      />
      <ul className="mt-5 space-y-4">
        {rows.length === 0 ? <li className="text-[13px] text-muted-foreground">No doctor on duty.</li> : null}
        {rows.map((row) => {
          const total = row.done + row.waiting + (row.serving ? 1 : 0);
          const percent = total ? Math.round((row.done / total) * 100) : 0;
          return (
            <li key={row.doctor.id}>
              <button type="button" onClick={() => onOpenQueue(row.doctor.id)} className="flex w-full items-center gap-3 text-left">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted text-[13px] font-semibold text-foreground/75">{initials(row.doctor.name)}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13.5px] font-medium text-foreground">{row.doctor.name}</span>
                    <span className="shrink-0 text-[12.5px] tabular-nums text-foreground">
                      {row.done}
                      <span className="text-muted-foreground"> / {total}</span>
                    </span>
                  </span>
                  <span className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-muted">
                    <span className={cn("block h-full rounded-full", row.delay > 0 ? "bg-chart-4" : "bg-primary", hatch)} style={{ width: `${Math.max(percent, row.done ? 6 : 0)}%` }} />
                  </span>
                  <span className="mt-1 block text-[11.5px] text-muted-foreground">
                    {row.paused ? "Paused" : row.serving ? `With #${row.serving.tokenNo}` : "Room free"}
                    {row.delay > 0 ? ` · ${row.delay} min behind` : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// --- Up next and recent ------------------------------------------------------------------------------

const STATUS: Record<string, { label: string; className: string }> = {
  waiting: { label: "Waiting", className: "text-warning" },
  serving: { label: "With doctor", className: "text-info" },
  done: { label: "Seen", className: "text-success" },
  no_show: { label: "Missed", className: "text-destructive" },
  cancelled: { label: "Cancelled", className: "text-muted-foreground" },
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
  const list = (view === "next" ? next : recent).slice(0, 8);
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardTitle
        title="Patients"
        action={
          <div className="inline-flex rounded-lg border border-border/80 p-0.5 text-[12px] font-medium">
            {(["next", "recent"] as const).map((value) => (
              <button key={value} type="button" onClick={() => setView(value)} className={cn("rounded-md px-2.5 py-1", view === value ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {value === "next" ? "Up next" : "Recent"}
              </button>
            ))}
          </div>
        }
      />
      <div className="mt-5 flex items-center justify-between text-[12.5px] text-muted-foreground">
        <span>Patient</span>
        <span>{view === "next" ? "Status" : "Fee"}</span>
      </div>
      <ul className="mt-2 flex-1 divide-y divide-border/50">
        {list.length === 0 ? (
          <li className="py-10 text-center text-[13px] text-muted-foreground">{view === "next" ? "Nobody waiting." : "No visits finished yet."}</li>
        ) : null}
        {list.map(({ card, doctor, stage }) => {
          const status = STATUS[stage] ?? STATUS.waiting!;
          const fee = card.consultationFee ?? 0;
          return (
            <li key={card.id}>
              <button type="button" onClick={() => onOpenQueue(doctor.id)} className="flex w-full items-center gap-3 py-3 text-left">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-[12.5px] font-semibold text-foreground/80 tabular-nums">#{card.tokenNo}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 truncate text-[13.5px] font-medium text-foreground">
                    {card.patientName}
                    {card.source === "whatsapp" ? <MessageCircle className="size-3.5 shrink-0 text-[#1fa855]" /> : null}
                  </span>
                  <span className="block truncate text-[12px] text-muted-foreground">{doctor.name}</span>
                </span>
                <span className="shrink-0 text-right">
                  {view === "next" ? (
                    <span className={cn("text-[12.5px] font-medium", status.className)}>{status.label}</span>
                  ) : (
                    <>
                      <span className="block text-[13px] font-medium tabular-nums text-foreground">{fee ? rupees(fee) : "—"}</span>
                      <span className={cn("block text-[11.5px]", card.paymentStatus === "paid" ? "text-success" : card.paymentStatus === "free" ? "text-muted-foreground" : "text-warning")}>
                        {stage === "done" ? (card.paymentStatus === "paid" ? "Paid" : card.paymentStatus === "free" ? "Free" : "Pending") : status.label}
                      </span>
                    </>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
