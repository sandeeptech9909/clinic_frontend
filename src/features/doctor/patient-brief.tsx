"use client";

import { patientBriefQuery, type BriefLabTrend, type BriefTrend } from "@/api/care/insights.api";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarClock, History, House, Pill } from "lucide-react";
import { ConsultSection, SectionAction } from "./consult-section";

const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const monthYear = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const TREND_LABEL: Record<BriefTrend["kind"], string> = { bp: "BP", sugar: "Sugar", weight: "Weight", pulse: "Pulse" };

function Spark({ points, high }: { points: Array<{ value: number }>; high: boolean }) {
  if (points.length < 2) return null;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const path = values.map((value, index) => `${(index / (values.length - 1)) * 56},${18 - ((value - min) / span) * 16 + 1}`).join(" ");
  return (
    <svg viewBox="0 0 56 20" className="h-5 w-14" aria-hidden>
      <polyline points={path} fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={high ? "stroke-destructive" : "stroke-primary"} />
    </svg>
  );
}

function TrendTile({ trend }: { trend: BriefTrend }) {
  const Arrow = trend.direction === "up" ? ArrowUpRight : trend.direction === "down" ? ArrowDownRight : ArrowRight;
  return (
    <div className={cn("min-w-0 rounded-xl px-3 py-2", trend.high ? "bg-destructive/8 ring-1 ring-destructive/25" : "bg-muted/60")}>
      <p className="flex items-center gap-1 text-[11.5px] font-medium text-muted-foreground">
        {TREND_LABEL[trend.kind]}
        {trend.source === "home" ? <House className="size-3" aria-label="Home reading" /> : null}
        <span className="ml-auto">{shortDate(trend.at)}</span>
      </p>
      <div className="mt-0.5 flex items-end justify-between gap-2">
        <p className={cn("truncate text-[15px] leading-tight font-semibold tabular-nums", trend.high ? "text-destructive" : "text-foreground")}>
          {trend.latest}
          <span className="ml-1 text-[11px] font-medium text-muted-foreground">{trend.unit}</span>
        </p>
        <span className="flex shrink-0 items-center gap-0.5">
          <Spark points={trend.points} high={trend.high} />
          {trend.direction ? <Arrow className={cn("size-3.5", trend.direction === "steady" ? "text-muted-foreground" : trend.high ? "text-destructive" : "text-foreground/70")} aria-label={trend.direction} /> : null}
        </span>
      </div>
    </div>
  );
}

/** One lab test over time (AI-read reports): the latest value, its flag, and the line so far. */
function LabTrendTile({ trend }: { trend: BriefLabTrend }) {
  const Arrow = trend.direction === "up" ? ArrowUpRight : trend.direction === "down" ? ArrowDownRight : ArrowRight;
  const off = trend.flag !== "normal";
  return (
    <div className={cn("min-w-0 rounded-xl px-3 py-2", off ? "bg-destructive/8 ring-1 ring-destructive/25" : "bg-muted/60")}>
      <p className="flex items-center gap-1 text-[11.5px] font-medium text-muted-foreground">
        <span className="truncate">{trend.name}</span>
        <span className="ml-auto shrink-0">{shortDate(trend.at)}</span>
      </p>
      <div className="mt-0.5 flex items-end justify-between gap-2">
        <p className={cn("truncate text-[15px] leading-tight font-semibold tabular-nums", off ? "text-destructive" : "text-foreground")}>
          {trend.latest}
          {trend.unit ? <span className="ml-1 text-[11px] font-medium text-muted-foreground">{trend.unit}</span> : null}
          {off ? <span className="ml-1 text-[11px]">{trend.flag === "high" ? "↑" : "↓"}</span> : null}
        </p>
        <span className="flex shrink-0 items-center gap-0.5">
          <Spark points={trend.points} high={off} />
          {trend.direction ? <Arrow className={cn("size-3.5", trend.direction === "steady" ? "text-muted-foreground" : off ? "text-destructive" : "text-foreground/70")} aria-label={trend.direction} /> : null}
        </span>
      </div>
    </div>
  );
}

/**
 * The patient in thirty seconds, before they sit down: how often they have come, how their BP,
 * sugar and weight are moving (clinic and home readings), what they are still taking, the last
 * three visits, and anything due. Allergies sit in the medical alert just above it.
 */
export function PatientBrief({ patientId, visitId, className, onOpenHistory }: { patientId: string; visitId?: string | null; className?: string; onOpenHistory?: () => void }) {
  const brief = useQuery(patientBriefQuery(patientId, visitId));
  const historyAction = onOpenHistory ? <SectionAction icon={History} label="Full history" onClick={onOpenHistory} /> : undefined;
  if (brief.isPending) return <Skeleton className={cn("h-28 rounded-2xl", className)} />;
  if (brief.isError || !brief.data) return null;
  const data = brief.data;

  // With no earlier visit, a "trend" is only today's vitals, which the desk already shows.
  if (data.visitCount === 0 && data.due.length === 0 && data.labFlags.length === 0 && data.labTrends.length === 0) {
    return null;
  }

  const hint = data.visitCount
    ? `${data.visitCount} earlier ${data.visitCount === 1 ? "visit" : "visits"}${data.firstVisit ? ` since ${monthYear(data.firstVisit)}` : ""}${data.lastVisit ? ` · last ${shortDate(data.lastVisit)}` : ""}`
    : "First visit here";

  return (
    <ConsultSection icon={History} title="Past visits" hint={hint} className={className} bodyClassName="space-y-3" action={historyAction}>

      {data.due.length ? (
        <ul className="space-y-1">
          {data.due.map((line) => (
            <li key={line} className="flex items-start gap-2 rounded-lg bg-warning/10 px-2.5 py-1.5 text-[12.5px] font-medium text-warning">
              <CalendarClock className="mt-0.5 size-3.5 shrink-0" />
              {line}
            </li>
          ))}
        </ul>
      ) : null}

      {data.trends.length ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {data.trends.map((trend) => (
            <TrendTile key={trend.kind} trend={trend} />
          ))}
        </div>
      ) : null}

      {data.labTrends.length ? (
        <div>
          <p className="mb-1.5 text-[11.5px] font-medium text-muted-foreground">Lab values over time (read by AI, check the report)</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {data.labTrends.map((trend) => (
              <LabTrendTile key={trend.key} trend={trend} />
            ))}
          </div>
        </div>
      ) : null}

      {data.labFlags.length ? (
        <div>
          <p className="mb-1.5 text-[11.5px] font-medium text-muted-foreground">Lab values out of range (read by AI, check the report)</p>
          <ul className="flex flex-wrap gap-1.5">
            {data.labFlags.map((row) => (
              <li key={row.test} className={cn("inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px]", row.flag === "high" ? "bg-destructive/8 text-destructive" : "bg-chart-3/10 text-chart-3")}>
                <span className="font-medium">{row.test}</span>
                <span className="font-semibold tabular-nums">
                  {row.value}
                  {row.unit ? ` ${row.unit}` : ""}
                </span>
                <span className="text-muted-foreground">{row.flag === "high" ? "↑" : "↓"} {shortDate(row.date)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.adherence ? (
        <p className={cn("text-[12px]", data.adherence.taken / data.adherence.total >= 0.8 ? "text-success" : "text-warning")}>
          Medicine reminders: took {data.adherence.taken} of {data.adherence.total} doses in the last 14 days
        </p>
      ) : null}

      {data.currentMeds.length ? (
        <div>
          <p className="mb-1.5 text-[11.5px] font-medium text-muted-foreground">Still taking</p>
          <ul className="flex flex-wrap gap-1.5">
            {data.currentMeds.map((med) => (
              <li key={med.name} className="inline-flex items-center gap-1.5 rounded-lg bg-success/10 px-2 py-1 text-[12px] text-foreground">
                <Pill className="size-3 text-success" />
                <span className="font-medium">{med.name}</span>
                {med.dose ? <span className="text-muted-foreground">{med.dose}</span> : null}
                <span className="text-muted-foreground">till {shortDate(med.until)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {data.lastVisits.length ? (
        <div>
          <p className="mb-1 text-[11.5px] font-medium text-muted-foreground">Last {data.lastVisits.length === 1 ? "visit" : `${data.lastVisits.length} visits`}</p>
          <ol className="space-y-1">
            {data.lastVisits.map((visit) => (
              <li key={visit.id} className="flex gap-2.5 text-[12.5px]">
                <span className="w-12 shrink-0 font-medium tabular-nums text-muted-foreground">{shortDate(visit.date)}</span>
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium text-foreground">{visit.diagnosis || visit.complaints || "No diagnosis noted"}</span>
                  {visit.medicines.length ? <span className="text-muted-foreground"> · {visit.medicines.join(", ")}</span> : null}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </ConsultSection>
  );
}
