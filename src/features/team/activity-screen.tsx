"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { activityQuery, type ActivityGroup, type ActivityPage } from "@/api/care/insights.api";
import { Page } from "@/components/shell/page";
import { FilterBar, FilterChip, PeriodPicker } from "@/components/ui/filters";
import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/features/dashboard/clinic-overview";
import { useClinicToday } from "@/lib/clinic-clock";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarCheck2, ChevronLeft, ChevronRight, Eye, FileText, IndianRupee, Settings2, Stethoscope, UserCog, Users, X } from "lucide-react";
import Link from "next/link";
import { useState, type ComponentType } from "react";

type Preset = "today" | "7d" | "30d" | "custom";

const GROUP: Record<ActivityGroup, { label: string; icon: ComponentType<{ className?: string }>; tint: string }> = {
  visits: { label: "Visits", icon: Stethoscope, tint: "bg-primary/10 text-primary" },
  payments: { label: "Payments", icon: IndianRupee, tint: "bg-success/10 text-success" },
  patients: { label: "Patient files", icon: Eye, tint: "bg-chart-3/12 text-chart-3" },
  prescriptions: { label: "Prescriptions", icon: FileText, tint: "bg-chart-4/15 text-chart-4" },
  staff: { label: "Staff and access", icon: UserCog, tint: "bg-chart-5/12 text-chart-5" },
  attendance: { label: "Attendance", icon: CalendarCheck2, tint: "bg-muted text-foreground/70" },
  settings: { label: "Settings", icon: Settings2, tint: "bg-muted text-foreground/70" },
};

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const dayHeading = (iso: string, today: string) => {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
};
const roleWord = (role: string | null) => (role === "receptionist" ? "Reception" : role === "doctor" ? "Doctor" : role === "owner" ? "Owner" : role === "collector" ? "Collector" : "");

const niceDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Older entries were saved with raw words ("In", "2026-12-04 · absent"); read them as a person would say them. */
function tidy(label: string, detail: string | null) {
  if (label === "Punched in or out" && (detail === "In" || detail === "Out")) return { label: detail === "In" ? "Marked in" : "Marked out", detail: null };
  const readable = detail
    ?.replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (date) => niceDay(date))
    .replace(/ · (present|absent|leave|half)$/, (_, mark: string) => ` as ${mark === "half" ? "half day" : mark}`);
  return { label, detail: readable ?? null };
}

function rangeFor(preset: Preset, today: string, custom: { from: string; to: string }) {
  if (preset === "today") return { from: today, to: today };
  if (preset === "7d") return { from: addDays(today, -6), to: today };
  if (preset === "30d") return { from: addDays(today, -29), to: today };
  return custom;
}

/**
 * The owner's activity log: who opened which patient's file, changed which bill, cancelled which
 * visit, and when. Filter by person, kind of action, dates, or one patient's whole trail.
 */
export function ActivityScreen() {
  const session = useQuery(sessionQuery);
  const today = useClinicToday(session.data?.clinic?.timezone || "Asia/Kolkata");
  const [preset, setPreset] = useState<Preset>("7d");
  const [custom, setCustom] = useState({ from: addDays(today, -6), to: today });
  const [staffId, setStaffId] = useState("");
  const [group, setGroup] = useState<ActivityGroup | "">("");
  const [patient, setPatient] = useState<{ id: string; label: string } | null>(null);
  const [page, setPage] = useState(0);
  const range = rangeFor(preset, today, custom);
  const log = useQuery({
    ...activityQuery({ ...range, staffId: staffId || undefined, group: group || undefined, patientId: patient?.id, page }),
    placeholderData: keepPreviousData,
  });
  const data = log.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const active = [staffId, group, patient].filter(Boolean).length;

  // Entries grouped under their day.
  const byDay: Array<{ day: string; items: ActivityPage["items"] }> = [];
  for (const item of data?.items ?? []) {
    const day = dayHeading(item.at, today);
    const last = byDay.at(-1);
    if (last && last.day === day) last.items.push(item);
    else byDay.push({ day, items: [item] });
  }

  function reset() {
    setStaffId("");
    setGroup("");
    setPatient(null);
    setPage(0);
  }

  return (
    <Page>
      <h1 className="sr-only">Activity log</h1>
      <FilterBar active={active} onClear={reset}>
        <PeriodPicker
          value={preset}
          onChange={(value) => {
            setPreset(value);
            setPage(0);
          }}
          from={range.from}
          to={range.to}
          max={today}
          presets={[
            { value: "today", label: "Today" },
            { value: "7d", label: "Last 7 days" },
            { value: "30d", label: "Last 30 days" },
            { value: "custom", label: "Custom" },
          ]}
          custom={{
            value: "custom",
            onApply: (next) => {
              setCustom(next);
              setPage(0);
            },
          }}
        />
        <FilterChip
          label="Person"
          icon={Users}
          value={staffId}
          allLabel="Everyone"
          onChange={(value) => {
            setStaffId(value);
            setPage(0);
          }}
          options={(data?.people ?? []).map((person) => ({ value: person.id, label: person.name, hint: roleWord(person.role) }))}
        />
        <FilterChip
          label="Kind"
          value={group}
          allLabel="Everything"
          onChange={(value) => {
            setGroup(value);
            setPage(0);
          }}
          options={(Object.keys(GROUP) as ActivityGroup[]).map((key) => ({ value: key, label: GROUP[key].label }))}
        />
        {patient ? (
          <button
            type="button"
            onClick={() => {
              setPatient(null);
              setPage(0);
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-primary/10 px-3 text-[12.5px] font-medium whitespace-nowrap text-primary ring-1 ring-primary/25"
          >
            Patient: {patient.label}
            <X className="size-3.5" />
          </button>
        ) : null}
      </FilterBar>

      <Card className="p-0 sm:p-0">
        <div className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-3 sm:px-5">
          <div>
            <h2 className="text-[15px] font-semibold">Activity</h2>
            <p className="text-[12px] text-muted-foreground">{data ? `${data.total.toLocaleString("en-IN")} ${data.total === 1 ? "entry" : "entries"}` : "Loading…"} · tap a patient to see everything about them</p>
          </div>
          {pages > 1 ? (
            <div className="flex items-center gap-1 text-[12px] text-muted-foreground">
              <span className="mr-1 tabular-nums">
                {page + 1} / {pages}
              </span>
              <button type="button" aria-label="Newer" disabled={page === 0} onClick={() => setPage(page - 1)} className="grid size-8 place-items-center rounded-lg ring-1 ring-border hover:bg-muted disabled:opacity-40">
                <ChevronLeft className="size-4" />
              </button>
              <button type="button" aria-label="Older" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="grid size-8 place-items-center rounded-lg ring-1 ring-border hover:bg-muted disabled:opacity-40">
                <ChevronRight className="size-4" />
              </button>
            </div>
          ) : null}
        </div>

        {log.isPending ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3, 4].map((row) => (
              <Skeleton key={row} className="h-12 rounded-xl" />
            ))}
          </div>
        ) : log.isError ? (
          <p className="px-5 py-10 text-center text-[13px] text-destructive">{log.error instanceof ApiError ? log.error.message : "Could not load the activity log."}</p>
        ) : byDay.length === 0 ? (
          <p className="px-5 py-14 text-center text-[13px] text-muted-foreground">Nothing recorded for these filters.</p>
        ) : (
          <div className={cn("divide-y divide-border/60", log.isFetching && "opacity-70")}>
            {byDay.map((section) => (
              <section key={section.day}>
                <p className="sticky top-0 z-[1] bg-muted/60 px-4 py-1.5 text-[11.5px] font-semibold tracking-[0.02em] text-muted-foreground backdrop-blur sm:px-5">{section.day}</p>
                <ul>
                  {section.items.map((item) => {
                    const meta = GROUP[item.group as ActivityGroup] ?? GROUP.settings;
                    const words = tidy(item.label, item.detail ?? null);
                    return (
                      <li key={item.id} className="flex items-start gap-3 px-4 py-2.5 sm:px-5">
                        <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg", meta.tint)}>
                          <meta.icon className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px]">
                            <button type="button" className="font-semibold hover:text-primary" onClick={() => item.actor && (setStaffId(item.actor.id), setPage(0))}>
                              {item.actor?.name ?? "WhatsApp / system"}
                            </button>{" "}
                            <span className="text-foreground/80">{words.label.charAt(0).toLowerCase() + words.label.slice(1)}</span>
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-muted-foreground">
                            {item.about ? (
                              item.about.patientId ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPatient({ id: item.about!.patientId!, label: item.about!.label.split(" · ")[0]! });
                                    setPage(0);
                                  }}
                                  className="font-medium text-foreground/80 hover:text-primary hover:underline"
                                >
                                  {item.about.label}
                                </button>
                              ) : (
                                <span className="font-medium text-foreground/80">{item.about.label}</span>
                              )
                            ) : null}
                            {words.detail ? <span>{item.about ? "· " : ""}{words.detail}</span> : null}
                            {item.actor?.role ? <span className="rounded bg-muted px-1 text-[10.5px]">{roleWord(item.actor.role)}</span> : null}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11.5px] text-muted-foreground tabular-nums">{time(item.at)}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>
      <p className="px-1 text-[11.5px] text-muted-foreground">
        Kept for every login. Patient files are logged once per person every few minutes. Change who can open what in{" "}
        <Link href="/app/team" className="font-medium text-primary hover:underline">
          Reception → Access
        </Link>
        .
      </p>
    </Page>
  );
}
