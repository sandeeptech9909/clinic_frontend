"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { labVisitsQuery } from "@/api/lab/lab.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useClinicToday } from "@/lib/clinic-clock";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Bike, FileText, FlaskConical, Home, Plus, TestTube } from "lucide-react";
import Link from "next/link";
import { DayClosePanel } from "@/features/dashboard/day-close-panel";
import { DueAgingPanel } from "@/features/dashboard/due-aging-panel";
import { PatientDuesPanel } from "@/features/dashboard/patient-dues-panel";
import { FieldBoard, Kpi } from "./lab-desk-screen";

const STATUS_LABEL: Record<string, { label: string; tone: string }> = {
  booked: { label: "To collect", tone: "bg-warning/10 text-warning" },
  collected: { label: "Sample taken", tone: "bg-primary/10 text-primary" },
  processing: { label: "Processing", tone: "bg-primary/10 text-primary" },
  ready: { label: "Report sent", tone: "bg-success/10 text-success" },
};

function greeting(hour: number) {
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/**
 * A lab's first screen: today's samples at the lab and at home, reports still to send, money taken,
 * where the collectors are, and the next visits. Each row opens the Samples desk.
 */
export function LabDashboard() {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const today = useClinicToday(clinic?.timezone || "Asia/Kolkata");
  const visits = useQuery(labVisitsQuery(today));
  const rows = (visits.data ?? []).filter((row) => row.status !== "cancelled");
  const homeAllowed = clinic?.allowHomeCollection === true;
  const pending = rows.filter((row) => row.lab.sampleStatus !== "ready");
  const toCollect = rows.filter((row) => row.lab.sampleStatus === "booked");
  const collected = rows.filter((row) => row.paymentStatus === "paid").reduce((sum, row) => sum + row.total, 0);
  const due = rows.filter((row) => row.paymentStatus !== "paid").reduce((sum, row) => sum + row.total, 0);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: clinic?.timezone || "Asia/Kolkata" }).format(new Date()));
  const next = toCollect
    .slice()
    .sort((a, b) => (a.timeSlot ?? "~").localeCompare(b.timeSlot ?? "~"))
    .slice(0, 6);

  return (
    <Page>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/20 bg-linear-to-br from-primary/10 via-card to-card p-5">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">
            {greeting(hour)}, {session.data?.name?.split(" ")[0] ?? ""}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {new Date(`${today}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · {rows.length} {rows.length === 1 ? "booking" : "bookings"} today
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {clinic?.bookingPageUrl ? (
            <Button render={<a href={clinic.bookingPageUrl} target="_blank" rel="noreferrer" />} nativeButton={false} className="gap-1.5">
              <Plus className="size-4" /> New booking
            </Button>
          ) : null}
          <Button render={<Link href="/app/lab" />} nativeButton={false} variant="outline" className="gap-1.5">
            <FlaskConical className="size-4" /> Open samples
          </Button>
        </div>
      </section>

      {visits.isPending ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Kpi label="To collect" value={String(toCollect.length)} tone={toCollect.length ? "warn" : undefined} />
          <Kpi label="Home visits" value={String(rows.filter((row) => row.lab.collection === "home").length)} />
          <Kpi label="Reports to send" value={String(pending.length)} tone={pending.length ? "warn" : undefined} />
          <Kpi label="Collected" value={`₹${collected.toLocaleString("en-IN")}`} tone="good" />
        </div>
      )}

      {homeAllowed ? <FieldBoard date={today} /> : null}
      {session.data?.role === "owner" || session.data?.role === "receptionist" ? (
        <>
          <PatientDuesPanel />
          <DueAgingPanel />
          <DayClosePanel date={today} />
        </>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="rounded-2xl border border-border bg-card">
          <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
            <h2 className="text-sm font-bold">Next to collect</h2>
            <Link href="/app/lab" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
              All samples <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {next.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">{rows.length ? "Every sample of today is taken." : "No bookings today yet. Share your booking link on WhatsApp and with clinics nearby."}</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {next.map((row) => {
                const status = STATUS_LABEL[row.lab.sampleStatus] ?? STATUS_LABEL.booked!;
                return (
                  <li key={row.id}>
                    <Link href="/app/lab" className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 font-mono text-xs font-bold text-primary">#{row.tokenNo}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{row.patientName}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">{row.lab.tests.map((test) => test.name).join(", ")}</span>
                      </span>
                      <span className="hidden shrink-0 items-center gap-1 text-[11px] text-muted-foreground sm:inline-flex">
                        {row.lab.collection === "home" ? <Home className="size-3" /> : <FlaskConical className="size-3" />}
                        {row.timeSlot ? row.timeSlot.split(" - ")[0] : "Queue"}
                      </span>
                      <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold", status.tone)}>{status.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="flex flex-col gap-2">
          <QuickLink href="/app/lab/tests" icon={<TestTube className="size-4" />} title="Tests and packages" detail="Prices, fasting and home collection" />
          <QuickLink href="/app/lab/referrals" icon={<FileText className="size-4" />} title="Referrals" detail="Doctors who send you patients" />
          {homeAllowed ? <QuickLink href="/collect" icon={<Bike className="size-4" />} title="My collections" detail="The home visits you are sent on" /> : null}
          {due > 0 ? (
            <p className="rounded-xl border border-warning/30 bg-warning/5 px-3 py-2.5 text-xs">
              <b>₹{due.toLocaleString("en-IN")}</b> still to collect today.
            </p>
          ) : null}
        </aside>
      </div>
    </Page>
  );
}

function QuickLink({ href, icon, title, detail }: { href: string; icon: React.ReactNode; title: string; detail: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5 hover:border-primary/40">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block truncate text-[11px] text-muted-foreground">{detail}</span>
      </span>
      <ArrowRight className="size-4 text-muted-foreground" />
    </Link>
  );
}
