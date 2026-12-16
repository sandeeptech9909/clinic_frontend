"use client";

import type { Session } from "@/api/auth/auth.api";
import { mobileLinks } from "@/components/shell/clinic-mobile-nav";
import type { QueueCard } from "@/api/queue/queue.api";
import Image from "next/image";
import { Modal } from "@/components/ui/modal";
import { useBookingQr } from "@/features/settings/use-booking-qr";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  CalendarPlus,
  BookMarked,
  History,
  CheckCircle2,
  Hourglass,
  IndianRupee,
  LayoutList,
  QrCode,
  Stethoscope,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState, type ComponentType, type ReactNode } from "react";

/**
 * The clinic's day as one even board: four numbers across the top, then the charts, then the
 * people. Every card in a row has the same height, so the board reads like a printed day sheet.
 */

export type DoctorRow = {
  doctor: { id: string; name: string; specialty?: string | null; onDuty?: boolean };
  waiting: number;
  expected: number;
  serving: QueueCard | null;
  done: number;
  delay: number;
  paused: boolean;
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
  return <section className={cn("min-w-0 rounded-lg border border-border bg-card p-2.5 sm:p-3", className)}>{children}</section>;
}

/** A dashboard card: tighter padding, and it fills its grid cell so a row lines up. */
export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <Card className={cn("flex h-full flex-col p-2.5 sm:p-3", className)}>{children}</Card>;
}

export function CardTitle({ title, hint, action }: { title: ReactNode; hint?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-8 items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-foreground">{title}</h2>
        {hint ? <p className="mt-0.5 text-xs font-medium text-muted-foreground sm:mr-10 sm:min-h-9">{hint}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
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
    <div className="relative flex min-w-0 flex-col gap-2 rounded-2xl border border-border/70 bg-card p-3 shadow-xs sm:p-4">
      <span className="relative grid size-10 shrink-0 place-items-center sm:absolute sm:right-3 sm:top-3">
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
        <p className="text-xs font-medium text-muted-foreground sm:mr-10 sm:min-h-9">{label}</p>
        <p className="wrap-anywhere text-[26px] leading-tight font-semibold tracking-[-0.02em] tabular-nums text-foreground">{value}</p>
        <p className={cn("text-[11.5px] leading-4", tone === "good" ? "text-success" : tone === "warn" ? "text-warning" : "text-muted-foreground")}>{note}</p>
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
    <section aria-label="Today’s numbers" className="grid shrink-0 grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
      <Stat label="Patients today" value={dash(String(total))} icon={Users} tint="bg-primary/10 text-primary" note={total ? `${done} seen · ${waiting} waiting` : "No visits yet"} />
      <Stat
        label="Waiting now"
        value={dash(String(waiting))}
        icon={Hourglass}
        tint="bg-chart-4/15 text-chart-4"
        tone={waiting ? "warn" : "good"}
        note={waiting ? [whatsappWaiting ? `${whatsappWaiting} WhatsApp` : "", walkinWaiting ? `${walkinWaiting} walk-in` : "", `~${minutesText(waiting * avgConsultMinutes)}`].filter(Boolean).join(" · ") : "Lobby is clear"}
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
    </section>
  );
}

export function BookingsTodayCard({ lanes }: { lanes: Lane[] }) {
  let booked = 0;
  let missed = 0;
  let arrived = 0;
  const from = { whatsapp: 0, walkin: 0, web: 0 };
  for (const lane of lanes) {
    for (const card of [lane.nowServing, ...lane.waiting, ...lane.done]) {
      if (!card || card.status === "cancelled") continue;
      booked += 1;
      from[card.source] += 1;
      if (card.status === "no_show") missed += 1;
      else if (card.arrivedAt || card.startedAt || card.status === "arrived" || card.status === "in_consultation" || card.status === "done") arrived += 1;
    }
  }
  const sources = [
    { key: "whatsapp", label: "WhatsApp", value: from.whatsapp, bar: "bg-success" },
    { key: "walkin", label: "Walk-in", value: from.walkin, bar: "bg-chart-4" },
    { key: "web", label: "QR / online", value: from.web, bar: "bg-chart-3" },
  ];
  return (
    <Panel>
      <CardTitle title="Bookings today" hint="All visits except cancellations" />
      <dl className="my-3 grid grid-cols-3 gap-1.5 text-center">
        {[["Booked", booked], ["Arrived", arrived], ["Missed", missed]].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-muted/50 py-2">
            <dt className="text-[11px] text-muted-foreground">{label}</dt>
            <dd className={cn("text-base font-semibold tabular-nums", label === "Missed" && missed > 0 && "text-destructive")}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
        {sources.map(source => <span key={source.key} className={source.bar} style={{width: booked ? (100 * source.value / booked) + "%" : 0}} />)}
      </div>
      <ul className="mt-3 flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground">
        {sources.map(source => <li key={source.key} className="flex items-center gap-1">
          <span className={cn("size-2 rounded-full", source.bar)} />{source.label}
          <strong className="text-foreground">{source.value}</strong>
        </li>)}
      </ul>
    </Panel>
  );
}

// --- Doctors --------------------------------------------------------------------------------------------------

export function DoctorsProgressCard({ rows, onOpenQueue }: { rows: DoctorRow[]; onOpenQueue?: (doctorId?: string) => void }) {
  return (
    <Panel>
      <CardTitle
        title="Doctors"
        hint={`${rows.filter(row => row.doctor.onDuty !== false).length} of ${rows.length} on duty`}
      />
      <div className="mt-3 hidden grid-cols-[minmax(0,1fr)_7rem_4rem] gap-3 border-b border-border/60 pb-1.5 text-[11px] font-medium text-muted-foreground sm:grid">
        <span>Doctor</span>
        <span>Seen</span>
        <span className="text-right">Waiting</span>
      </div>
      <ul className="divide-y divide-border/50">
        {rows.length === 0 ? <li className="py-8 text-center text-[13px] text-muted-foreground">No doctor on duty.</li> : null}
        {rows.map((row) => {
          const total = row.done + row.waiting + row.expected + (row.serving ? 1 : 0);
          const percent = total ? Math.round((row.done / total) * 100) : 0;
          const status = row.doctor.onDuty === false ? "Off duty" : row.paused ? "Paused" : row.serving ? `With #${row.serving.tokenNo}` : "Room free";
          return (
            <li key={row.doctor.id}>
              <button type="button" disabled={!onOpenQueue} onClick={() => onOpenQueue?.(row.doctor.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-left sm:grid-cols-[minmax(0,1fr)_7rem_4rem]">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="relative grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-[11.5px] font-semibold text-foreground/75">
                    {initials(row.doctor.name)}
                    <span className={cn("absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-card", row.paused || row.doctor.onDuty === false ? "bg-muted-foreground" : row.serving ? "bg-chart-3" : "bg-success")} />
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

// --- Quick actions ---------------------------------------------------------------------------------------------------

export function DashboardActions({ session, soloOwner, canQueue, canDesk, canPatients, walkInHref, onOpenQueue }: {
  session: Session;
  soloOwner: boolean;
  canQueue: boolean;
  canDesk: boolean;
  canPatients: boolean;
  walkInHref: string | null;
  onOpenQueue: () => void;
}) {
  const owner = session.role === "owner";
  const doctor = session.role === "doctor";
  const bookingUrl = session.clinic?.bookingPageUrl || session.clinic?.bookingLink || null;
  const clinicName = session.clinic?.name;
  const mobile = new Set(mobileLinks(session, soloOwner).map(link => link.href));
  const [showQr, setShowQr] = useState(false);
  const qr = useBookingQr(showQr && canQueue ? bookingUrl : null);
  const actions: Array<{ label: string; icon: typeof Users; href?: string; onClick?: () => void }> = [];
  const consultation = { label: "Doctor desk", icon: Stethoscope, href: "/app/doctor" };
  if (doctor && canDesk) actions.push(consultation, { label: "Prescriptions", icon: BookMarked, href: "/app/rx-library" });
  if (canQueue) {
    if (walkInHref) actions.push({ label: "Walk-in", icon: UserPlus, href: walkInHref });
    actions.push({ label: "Queue", icon: LayoutList, onClick: onOpenQueue },
      { label: "Bookings", icon: CalendarPlus, href: "/app/appointments" });
  }
  if (canPatients) actions.push({ label: "Patients", icon: Users, href: "/app/patients" });
  if (!doctor && canDesk) actions.push(consultation);
  if (canQueue && (owner || bookingUrl)) actions.push({
    label: "Booking QR", icon: QrCode,
    ...(owner ? { href: "/app/settings#booking" } : { onClick: () => setShowQr(true) }),
  });
  if (canQueue && !owner && session.clinic?.kind !== "lab") actions.push({ label: "Visit history", icon: History, href: "/app/history" });
  if (!actions.length) return null;
  const inBar = (action: typeof actions[number]) => mobile.has(action.href?.split("?")[0] ?? (action.onClick === onOpenQueue ? "/app/queue" : ""));
  const firstMobile = actions.findIndex(action => !inBar(action));
  return (
    <section aria-label="Quick actions" className={cn("@container shrink-0", firstMobile < 0 && "hidden md:block")}>
      {showQr && canQueue && bookingUrl && <Modal open title="Booking QR" onClose={() => setShowQr(false)}>
        <div className="flex flex-col items-center gap-4 pb-5 text-center">
          <strong>{clinicName}</strong>
          {qr.data ? <Image unoptimized src={qr.data} alt="Clinic booking QR" width={264} height={264} className="max-w-full" />
            : qr.isError ? <p>QR unavailable. Use the booking link below.</p> : <Skeleton className="size-64" />}
          <a href={bookingUrl} target="_blank" rel="noreferrer" className="text-primary underline">Open booking page</a>
        </div>
      </Modal>}
      <h2 className="sr-only">{doctor ? session.soloDesk ? "Clinic shortcuts" : "My practice" : owner ? "Clinic shortcuts" : "Front desk"}</h2>
      <div className={cn("flex flex-wrap gap-2", actions.length === 6 && "md:grid md:grid-cols-3 @min-[850px]:grid-cols-6", actions.length === 8 && "md:grid md:grid-cols-4 @min-[1100px]:grid-cols-8")}>
        {actions.map((action, index) => {
          const body = <><action.icon className="size-4 shrink-0" /><span>{action.label}</span></>;
          const className = cn(
            "flex min-h-11 min-w-0 flex-[1_1_8rem] items-center justify-center gap-2 rounded-full border border-border bg-card sm:min-h-10 px-2 text-[12.5px] font-semibold transition-colors hover:bg-muted",
            inBar(action) && "hidden md:flex",
            index === 0 && "md:border-primary md:bg-primary md:text-primary-foreground md:hover:bg-primary/90",
            index === firstMobile && "max-md:border-primary max-md:bg-primary max-md:text-primary-foreground max-md:hover:bg-primary/90",
          );
          return action.href ? (
            <Link key={action.label} href={action.href} className={className}>
              {body}
            </Link>
          ) : (
            <button key={action.label} type="button" onClick={action.onClick} className={className}>
              {body}
            </button>
          );
        })}
      </div>
    </section>
  );
}
