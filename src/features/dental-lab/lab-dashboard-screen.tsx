"use client";

import { labDashboardQuery, type LabDashboard } from "@/api/dental-lab/dental-lab.api";
import { Page } from "@/components/shell/page";
import { buttonVariants } from "@/components/ui/button";
import { Segmented } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlarmClock,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  Circle,
  Inbox,
  Layers,
  Plus,
  ReceiptIndianRupee,
  Search,
  Sparkles,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { formatDay, inr, StatusPill } from "./case-parts";
import { LabPlanBanner } from "./lab-plan-banner";

/** Bench stages, lightest (just arrived) to darkest (on its way out): one hue, so the order reads at a glance. */
const STAGE_TONE: Record<string, string> = {
  placed: "bg-primary/25",
  received: "bg-primary/40",
  in_progress: "bg-primary/60",
  trial: "bg-primary/80",
  rework: "bg-destructive/70",
  dispatched: "bg-primary",
};

const TONE = {
  default: { tile: "border-primary/15 bg-primary/8 text-primary", card: "border-border" },
  good: { tile: "border-success/20 bg-success/10 text-success", card: "border-border" },
  warn: { tile: "border-warning/25 bg-warning/10 text-warning", card: "border-warning/40" },
  bad: { tile: "border-destructive/20 bg-destructive/10 text-destructive", card: "border-destructive/40" },
} as const;
type Tone = keyof typeof TONE;

function greeting() {
  const hour = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

const caseLabel = (row: { orderId?: string; caseNo: number }) => row.orderId ?? `#${row.caseNo}`;

/**
 * The dental lab's home. One 12-column grid at every width: what needs doing now, this month,
 * the bench and what is due, the last 8 weeks and the clinics, and what just happened.
 */
export function LabDashboardScreen() {
  const query = useQuery(labDashboardQuery);
  const data = query.data;

  return (
    <Page>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-[-0.02em] sm:text-2xl">{greeting()}</h1>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">{data ? `${data.labName} · ${formatDay(data.today)}` : " "}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Link href="/dental-lab/cases?view=all" className={buttonVariants({ variant: "outline", className: "h-10" })}>
            <Search className="size-4" /> Find an order
          </Link>
          <Link href="/dental-lab/cases/new" className={buttonVariants({ className: "h-10" })}>
            <Plus className="size-4" /> New order
          </Link>
        </div>
      </header>

      <LabPlanBanner />

      {!data ? (
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className={cn("h-[124px] rounded-xl", index === 4 && "col-span-2 md:col-span-1")} />
            ))}
          </div>
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <GetStarted data={data} />
          <NeedsYou data={data} />
          <section aria-label="Workshop" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
           {([["Pickup",data.now.pickups],["Unassigned",data.now.unassigned],["Trial",data.now.trial],["Held",data.now.held],["QC",data.now.qc]] as const).map(([title,count])=>
             <Link key={title} href={"/dental-lab/work?filter="+title} className="rounded-lg border bg-card p-3 text-xs hover:border-primary"><span>{title}</span><strong className="mt-1 block text-lg">{count??0}</strong></Link>)}
           {data.now.expected!=null&&<Link href="/dental-lab/invoices" className="rounded-lg border bg-card p-3 text-xs hover:border-primary">Due for collection today<strong className="mt-1 block text-lg">{inr(data.now.expected)}</strong></Link>}
          </section>
          <ThisMonth data={data} />
          <div className="grid gap-2.5 lg:grid-cols-12">
            <Bench data={data} className="lg:col-span-7" />
            <UpNext data={data} className="lg:col-span-5" />
            <Weeks data={data} className="lg:col-span-7" />
            <Clinics data={data} className="lg:col-span-5" />
          </div>
          <Recent data={data} />
        </div>
      )}
    </Page>
  );
}

// ——— Building blocks: one card, one head, one empty line, used by every panel below ———

function Card({ children, className }: { children: ReactNode; className?: string }) {
  // Compact cards — same size as Cases / Clinics / Prices table panels.
  return <section className={cn("flex min-w-0 flex-col rounded-lg border border-border bg-card p-2 sm:p-2.5", className)}>{children}</section>;
}

function CardHead({ icon: Icon, title, hint, action }: { icon: LucideIcon; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex min-h-8 items-start justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border/70 text-primary">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[14px] leading-tight font-semibold sm:text-[15px]">{title}</h2>
          {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
        </div>
      </div>
      {action ? <div className="shrink-0 pt-0.5">{action}</div> : null}
    </div>
  );
}

function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium whitespace-nowrap text-primary hover:underline">
      {children} <ArrowRight className="size-3.5" />
    </Link>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="grid flex-1 place-items-center rounded-xl bg-muted/40 px-3 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}

// ——— Get started ———

const SETUP_HIDDEN = "clinicturn.lab-setup-hidden";

/** A new lab's first steps. It leaves once all are done, or when the owner hides it. */
function GetStarted({ data }: { data: LabDashboard }) {
  const [hidden, setHidden] = useState(true);
  useEffect(() => setHidden(window.localStorage.getItem(SETUP_HIDDEN) === "1"), []);
  const done = data.setup.filter((step) => step.done).length;
  if (hidden || data.setup.length === 0 || done === data.setup.length) return null;
  return (
    <Card>
      <CardHead
        icon={Sparkles}
        title="Get your lab ready"
        hint={`${done} of ${data.setup.length} done`}
        action={
          <button
            type="button"
            aria-label="Hide these steps"
            className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
            onClick={() => {
              window.localStorage.setItem(SETUP_HIDDEN, "1");
              setHidden(true);
            }}
          >
            <X className="size-4" />
          </button>
        }
      />
      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${(done / data.setup.length) * 100}%` }} />
      </div>
      {/* Steps still to do: one row each, full width, so the card never leaves a hole. */}
      <ol className="mt-4 divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">
        {data.setup
          .filter((step) => !step.done)
          .map((step) => (
            <li key={step.key}>
              <Link href={step.href} className="flex min-h-12 items-center gap-3 px-3.5 py-2.5 text-sm font-medium hover:bg-primary/5">
                <Circle className="size-[18px] shrink-0 text-primary" />
                <span className="min-w-0 flex-1 leading-snug">{step.label}</span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
      </ol>
      {done ? (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          <span className="font-semibold">Done:</span>
          {data.setup
            .filter((step) => step.done)
            .map((step) => (
              <span key={step.key} className="inline-flex items-center gap-1">
                <CheckCircle2 className="size-3.5 text-success" /> {step.label}
              </span>
            ))}
        </p>
      ) : null}
    </Card>
  );
}

// ——— Needs you now: five equal tiles; on a phone the odd last one takes the full row ———

function NeedsYou({ data }: { data: LabDashboard }) {
  const tiles: Array<{ href: string; icon: LucideIcon; label: string; value: string | number; hint: string; tone: Tone }> = [
    { href: "/dental-lab/cases?view=new", icon: Inbox, label: "To accept", value: data.now.newOrders, hint: data.now.newOrders ? "From clinics. Check and accept." : "None waiting", tone: data.now.newOrders ? "warn" : "default" },
    { href: "/dental-lab/cases?view=late", icon: AlarmClock, label: "Late", value: data.now.late, hint: data.now.late ? "Past the date the clinic asked" : "Nothing late", tone: data.now.late ? "bad" : "good" },
    {
      href: "/dental-lab/cases?view=late",
      icon: CalendarClock,
      label: "Due today",
      value: data.now.dueToday,
      hint: data.now.urgent ? `${data.now.urgent} urgent order${data.now.urgent === 1 ? "" : "s"} open` : "Nothing urgent",
      tone: data.now.dueToday ? "warn" : "default",
    },
  ];
  if (data.owner) {
    tiles.push(
      { href: "/dental-lab/invoices", icon: ReceiptIndianRupee, label: "Ready to bill", value: data.now.readyToBill, hint: data.now.readyToBill ? "Delivered, not on an invoice yet" : "Every delivered order is billed", tone: data.now.readyToBill ? "warn" : "default" },
      {
        href: "/dental-lab/invoices",
        icon: Wallet,
        label: "Overdue",
        value: inr(data.now.overdueAmount),
        hint: data.now.overdueInvoices ? `${data.now.overdueInvoices} invoice${data.now.overdueInvoices === 1 ? "" : "s"} past the due date` : "All paid on time",
        tone: data.now.overdueAmount ? "bad" : "good",
      },
    );
  }
  return (
    // Rows always full: phone 2+2+1 (last one wide), tablet 3+2 (the two wider), wide screens 5 in a row.
    <section aria-label="Needs you now" className={cn("grid grid-cols-2 gap-1.5 sm:gap-2.5", tiles.length === 5 ? "md:grid-cols-6 xl:grid-cols-5" : "md:grid-cols-3")}>
      {tiles.map((tile, index) => {
        const Icon = tile.icon;
        const lastAlone = index === tiles.length - 1 && tiles.length % 2 === 1;
        return (
          <Link
            key={tile.label}
            href={tile.href}
            className={cn(
              "group flex min-h-[96px] flex-col rounded-lg border bg-card p-2.5 transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none sm:min-h-[112px] sm:p-3",
              TONE[tile.tone].card,
              lastAlone && "col-span-2",
              tiles.length === 5 ? (index < 3 ? "md:col-span-2" : "md:col-span-3") : "md:col-span-1",
              "xl:col-span-1",
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="truncate text-[12px] font-semibold text-muted-foreground sm:text-[13px]">{tile.label}</span>
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg border sm:size-8", TONE[tile.tone].tile)}>
                <Icon className="size-3.5 sm:size-4" />
              </span>
            </span>
            <span className="mt-1.5 text-xl leading-none font-bold tracking-tight tabular-nums sm:mt-2 sm:text-[26px]">{tile.value}</span>
            <span className="mt-auto pt-1.5 text-[11px] leading-snug text-muted-foreground sm:pt-2 sm:text-xs">{tile.hint}</span>
          </Link>
        );
      })}
    </section>
  );
}

// ——— This month: one strip, cells divided by lines, same height and alignment ———

function Delta({ now, before, money = false }: { now: number; before: number; money?: boolean }) {
  if (!before && !now) return <>Same as last month</>;
  if (!before) return <>Nothing last month</>;
  const change = Math.round(((now - before) / before) * 100);
  const up = change >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-0.5">
      <Icon className={cn("size-3.5 shrink-0", up ? "text-success" : "text-destructive")} />
      <span>
        {Math.abs(change)}% vs {money ? inr(before) : before} last month
      </span>
    </span>
  );
}

function ThisMonth({ data }: { data: LabDashboard }) {
  const month = data.month;
  const cells: Array<{ label: string; value: string | number; note: ReactNode; tone?: "warn" }> = [
    { label: "Orders in", value: month.received, note: <Delta now={month.received} before={month.receivedLast} /> },
    { label: "Delivered", value: month.delivered, note: <Delta now={month.delivered} before={month.deliveredLast} /> },
    { label: "On time", value: month.onTime === null ? "—" : `${month.onTime}%`, note: "Delivered by the date asked", tone: month.onTime !== null && month.onTime < 80 ? "warn" : undefined },
    { label: "Remakes", value: month.remakes, note: month.received ? `${Math.round((month.remakes / month.received) * 100)}% of cases in` : "None this month", tone: month.remakes ? "warn" : undefined },
  ];
  if (data.owner) {
    cells.push(
      { label: "Billed", value: inr(month.billed ?? 0), note: <Delta now={month.billed ?? 0} before={month.billedLast ?? 0} money /> },
      { label: "Collected", value: inr(month.collected ?? 0), note: `Clinics owe ${inr(month.outstanding ?? 0)}` },
    );
  }
  return (
    <Card className="overflow-hidden p-0 sm:p-0">
      <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-3 sm:px-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <BarChart3 className="size-4 text-primary" /> This month
        </h2>
        {data.owner ? <MoreLink href="/dental-lab/revenue">Revenue</MoreLink> : null}
      </div>
      {/* 1px gaps on a line-coloured ground: every inner line is drawn once, none on the card's edge. */}
      <dl className={cn("grid grid-cols-2 gap-px bg-border/60", cells.length === 6 ? "md:grid-cols-3 xl:grid-cols-6" : "md:grid-cols-4")}>
        {cells.map((cell) => (
          <div key={cell.label} className="flex min-h-[104px] flex-col bg-card px-4 py-3.5 sm:px-5">
            <dt className="text-xs font-semibold text-muted-foreground">{cell.label}</dt>
            <dd className={cn("mt-1.5 text-xl leading-none font-bold tabular-nums sm:text-[22px]", cell.tone === "warn" && "text-warning")}>{cell.value}</dd>
            <dd className="mt-auto pt-2 text-xs leading-snug text-muted-foreground">{cell.note}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

// ——— The bench: one bar for the whole, then one row per stage ———

function Bench({ data, className }: { data: LabDashboard; className?: string }) {
  const total = data.bench.reduce((sum, stage) => sum + stage.count, 0);
  const top = Math.max(1, ...data.bench.map((stage) => stage.count));
  return (
    <Card className={className}>
      <CardHead icon={Layers} title="On the bench" hint={`${total} open order${total === 1 ? "" : "s"}, by stage`} action={<MoreLink href="/dental-lab/cases">All orders</MoreLink>} />
      <div className="mt-4 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={data.bench.map((stage) => `${stage.label} ${stage.count}`).join(", ")}>
        {data.bench
          .filter((stage) => stage.count)
          .map((stage) => (
            <span key={stage.status} title={`${stage.label}: ${stage.count}`} className={cn("h-full", STAGE_TONE[stage.status])} style={{ width: `${(stage.count / total) * 100}%` }} />
          ))}
      </div>
      <ul className="mt-4 grid flex-1 content-start gap-x-6 sm:grid-cols-2">
        {data.bench.map((stage) => (
          <li key={stage.status} className="grid grid-cols-[auto_minmax(0,1fr)_2.5rem] items-center gap-x-2.5 border-b border-border/50 py-2.5 last:border-0 sm:[&:nth-last-child(2)]:border-0">
            <span className={cn("size-2.5 rounded-full", STAGE_TONE[stage.status])} />
            <span className="min-w-0">
              <span className="block text-sm leading-tight">{stage.label}</span>
              <span className="mt-1.5 block h-1 w-full overflow-hidden rounded-full bg-muted">
                <span className={cn("block h-full rounded-full", STAGE_TONE[stage.status])} style={{ width: `${(stage.count / top) * 100}%` }} />
              </span>
            </span>
            <span className="text-right text-base font-semibold tabular-nums">{stage.count}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ——— Up next: due soon, and the clinics' new orders, in one card ———

function UpNext({ data, className }: { data: LabDashboard; className?: string }) {
  const [view, setView] = useState<"due" | "new">(data.newOrders.length ? "new" : "due");
  const rows = view === "new" ? data.newOrders : data.dueSoon;
  return (
    <Card className={className}>
      <CardHead icon={CalendarClock} title="Up next" hint={view === "new" ? "Sent by clinics. Check and accept." : "Due in the next 7 days, late first"} />
      <Segmented
        className="mt-4 self-start"
        label="Up next"
        value={view}
        onChange={setView}
        options={[
          { value: "due", label: "Due soon", count: data.dueSoon.length },
          { value: "new", label: "To accept", count: data.newOrders.length },
        ]}
      />
      {rows.length === 0 ? (
        <div className="mt-3 flex flex-1">
          <Empty>{view === "new" ? "Nothing to accept from clinics." : "Nothing due this week."}</Empty>
        </div>
      ) : (
        <ul className="mt-2 max-h-[340px] flex-1 divide-y divide-border/60 overflow-x-hidden overflow-y-auto px-2 [scrollbar-width:thin]">
          {rows.map((row) => {
            const late = row.dueDate !== null && row.dueDate < data.today;
            return (
              <li key={row.id}>
                <Link href={`/dental-lab/cases/${row.id}`} className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-muted/50">
                  <span className="min-w-0">
                    <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                      <span className="shrink-0 font-semibold tabular-nums">{caseLabel(row)}</span>
                      <span className="truncate">· {row.clientName}</span>
                      {row.urgent ? <span className="shrink-0 rounded bg-destructive/10 px-1 text-[10px] font-bold text-destructive">URGENT</span> : null}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {row.workName}
                      {row.units > 1 ? ` × ${row.units}` : ""} · ref {row.patientName}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <StatusPill status={row.status} />
                    <span className={cn("text-[11px] whitespace-nowrap", late ? "font-semibold text-destructive" : "text-muted-foreground")}>
                      {row.dueDate ? `${late ? "Late · " : ""}${formatDay(row.dueDate)}` : "No date"}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 border-t border-border/60 pt-3">
        <MoreLink href={view === "new" ? "/dental-lab/cases?view=new" : "/dental-lab/cases?view=late"}>{view === "new" ? "All to accept" : "All due and late"}</MoreLink>
      </div>
    </Card>
  );
}

// ——— Last 8 weeks: paired bars on a baseline with light gridlines ———

function Weeks({ data, className }: { data: LabDashboard; className?: string }) {
  const peak = Math.max(1, ...data.weeks.flatMap((week) => [week.received, week.delivered]));
  const step = Math.max(1, Math.ceil(peak / 4));
  const top = step * 4;
  const label = (start: string) => new Date(`${start}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  const totals = data.weeks.reduce((sum, week) => ({ in: sum.in + week.received, out: sum.out + week.delivered }), { in: 0, out: 0 });
  return (
    <Card className={className}>
      <CardHead
        icon={Activity}
        title="Last 8 weeks"
        hint={`${totals.in} in · ${totals.out} delivered`}
        action={
          <span className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-primary/35" /> In
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-primary" /> Delivered
            </span>
          </span>
        }
      />
      <div className="mt-5 grid flex-1 grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2">
        <div className="relative h-44 text-right text-[10.5px] text-muted-foreground tabular-nums">
          {[4, 3, 2, 1, 0].map((mark) => (
            <span key={mark} className="absolute right-0 -translate-y-1/2" style={{ top: `${((4 - mark) / 4) * 100}%` }}>
              {mark * step}
            </span>
          ))}
        </div>
        <div className="relative h-44">
          {[0, 1, 2, 3].map((line) => (
            <span key={line} className="absolute inset-x-0 border-t border-dashed border-border/60" style={{ top: `${(line / 4) * 100}%` }} />
          ))}
          <span className="absolute inset-x-0 bottom-0 border-t border-border" />
          <div className="relative grid h-full grid-cols-8 items-end gap-1 sm:gap-2">
            {data.weeks.map((week) => (
              <div key={week.start} className="group relative flex h-full items-end justify-center gap-[2px]">
                <span className="w-[38%] max-w-4 rounded-t-[4px] bg-primary/35" style={{ height: `${(week.received / top) * 100}%`, minHeight: week.received ? 3 : 0 }} />
                <span className="w-[38%] max-w-4 rounded-t-[4px] bg-primary" style={{ height: `${(week.delivered / top) * 100}%`, minHeight: week.delivered ? 3 : 0 }} />
                <span className="pointer-events-none absolute -top-1 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-full rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md group-hover:block">
                  <span className="block font-semibold">Week of {label(week.start)}</span>
                  {week.received} in · {week.delivered} delivered
                </span>
              </div>
            ))}
          </div>
        </div>
        <span />
        <div className="mt-1.5 grid grid-cols-8 gap-1 text-center text-[10px] text-muted-foreground sm:gap-2 sm:text-[10.5px]">
          {data.weeks.map((week, index) => (
            // Every week on wide screens; every other one on a phone, so labels never overlap.
            <span key={week.start} className={cn("truncate", index % 2 === 1 && "max-sm:invisible")}>
              {label(week.start)}
            </span>
          ))}
        </div>
      </div>
    </Card>
  );
}

// ——— Clinics ———

function Clinics({ data, className }: { data: LabDashboard; className?: string }) {
  const top = Math.max(1, ...data.clinics.map((row) => row.cases));
  return (
    <Card className={className}>
      <CardHead icon={Building2} title="Top clinics this month" hint="By orders sent" action={<MoreLink href="/dental-lab/clinics">All</MoreLink>} />
      {data.clinics.length === 0 ? (
        <div className="mt-4 flex flex-1">
          <Empty>No orders yet this month.</Empty>
        </div>
      ) : (
        <ul className="mt-3 max-h-[300px] flex-1 divide-y divide-border/50 overflow-x-hidden overflow-y-auto px-2 [scrollbar-width:thin]">
          {data.clinics.map((row) => (
            <li key={row.clientId}>
              <Link href={`/dental-lab/clinics/${row.clientId}`} className="-mx-2 block rounded-xl px-2 py-2.5 hover:bg-muted/50">
                <span className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
                  <span className="truncate text-sm font-medium">{row.name}</span>
                  <span className="text-sm font-semibold tabular-nums">
                    {row.cases} <span className="text-xs font-normal text-muted-foreground">case{row.cases === 1 ? "" : "s"}</span>
                  </span>
                </span>
                <span className="mt-1.5 block h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(row.cases / top) * 100}%` }} />
                </span>
                {data.owner ? (
                  <span className="mt-1.5 flex justify-between gap-3 text-xs text-muted-foreground tabular-nums">
                    <span>Billed {inr(row.billed)}</span>
                    <span className={row.owes ? "font-semibold text-destructive" : undefined}>{row.owes ? `Owes ${inr(row.owes)}` : "Nothing due"}</span>
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ——— What just happened: two columns on wide screens, one on a phone ———

function Recent({ data }: { data: LabDashboard }) {
  const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <Card>
      <CardHead icon={Activity} title="Just happened" hint="The latest steps on any order" />
      {data.activity.length === 0 ? (
        <div className="mt-4 flex">
          <Empty>Nothing yet.</Empty>
        </div>
      ) : (
        <ol className="mt-3 grid gap-x-8 lg:grid-cols-2">
          {data.activity.map((event, index) => (
            <li key={`${event.caseId}-${event.at}-${index}`} className="border-b border-border/50">
              <Link href={`/dental-lab/cases/${event.caseId}`} className="-mx-2 grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-3 rounded-xl px-2 py-2.5 hover:bg-muted/50">
                <span className="pt-0.5">
                  <StatusPill status={event.status} />
                </span>
                <span className="min-w-0 text-sm">
                  <span className="block truncate">
                    <span className="font-semibold tabular-nums">{caseLabel(event)}</span> · {event.clientName} <span className="text-muted-foreground">(ref {event.patientName})</span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {when(event.at)} · {event.byName}
                    {event.note ? ` · ${event.note}` : ""}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
