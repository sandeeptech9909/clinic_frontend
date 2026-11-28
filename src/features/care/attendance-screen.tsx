"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { attendanceQuery, openSalarySlip, opsApi, type AttendanceDay, type AttendanceReport, type AttendanceRow } from "@/api/care/care.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { Card } from "@/features/dashboard/clinic-overview";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlarmClock, CalendarX2, ChevronLeft, ChevronRight, FileText, LogIn, LogOut, UserCheck, Users } from "lucide-react";
import { useState } from "react";

const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—");
const ampm = (hhmm: string | null) => {
  if (!hhmm) return "—";
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const monthLabel = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const hours = (minutes: number) => `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ""}`;
const rupees = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const shiftMonth = (month: string, by: number) => {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + by);
  return date.toISOString().slice(0, 7);
};

/** How each day reads on the register. */
const STATUS: Record<AttendanceRow["status"], { short: string; label: string; cell: string }> = {
  present: { short: "P", label: "Present", cell: "bg-success/15 text-success" },
  late: { short: "L", label: "Late", cell: "bg-warning/20 text-warning" },
  half: { short: "½", label: "Half day", cell: "bg-info/15 text-info" },
  leave: { short: "Lv", label: "Leave", cell: "bg-chart-3/15 text-chart-3" },
  absent: { short: "A", label: "Absent", cell: "bg-destructive/15 text-destructive" },
  off: { short: "–", label: "Day off", cell: "text-muted-foreground/40" },
  holiday: { short: "H", label: "Clinic closed", cell: "text-muted-foreground/60" },
  upcoming: { short: "", label: "Coming", cell: "text-muted-foreground/30" },
  not_in: { short: "?", label: "Not in yet", cell: "bg-muted text-muted-foreground" },
  unmarked: { short: "", label: "Not marked", cell: "bg-muted/50 text-muted-foreground/50" },
};
const CYCLE: AttendanceDay["mark"][] = ["present", "half", "leave", "absent"];

function dayTitle(row: AttendanceRow) {
  return [
    `${dayLabel(row.date)}: ${STATUS[row.status].label}`,
    row.shift ? `shift ${ampm(row.shift.start)}–${ampm(row.shift.end)}` : null,
    row.inTime ? `in ${ampm(row.inTime)}` : null,
    row.outTime ? `out ${ampm(row.outTime)}` : null,
    row.lateMinutes ? `${row.lateMinutes} min late` : null,
    row.earlyMinutes ? `left ${row.earlyMinutes} min early` : null,
    row.note,
  ]
    .filter(Boolean)
    .join(" · ");
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      {(["present", "late", "half", "leave", "absent", "holiday"] as const).map((key) => (
        <span key={key} className="inline-flex items-center gap-1">
          <span className={cn("grid h-4 min-w-4 place-items-center rounded px-0.5 text-[9.5px] font-bold", STATUS[key].cell)}>{STATUS[key].short}</span>
          {STATUS[key].label}
        </span>
      ))}
    </div>
  );
}

/** One person's month as a list (their own view, and the owner's detail). */
function MonthList({ report }: { report: AttendanceReport }) {
  const rows = report.days.filter((row) => row.status !== "upcoming" && row.status !== "off");
  return (
    <ul className="divide-y divide-border/60">
      {rows.length === 0 ? <li className="py-6 text-center text-[13px] text-muted-foreground">Nothing yet this month.</li> : null}
      {[...rows].reverse().map((row) => (
        <li key={row.date} className="flex items-center gap-3 py-2 text-[12.5px]">
          <span className="w-24 shrink-0 font-medium">{dayLabel(row.date)}</span>
          <span className={cn("grid h-6 min-w-7 shrink-0 place-items-center rounded-md px-1 text-[11px] font-bold", STATUS[row.status].cell)}>{STATUS[row.status].short || "·"}</span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground tabular-nums">
            {row.inTime ? `${ampm(row.inTime)} – ${row.outTime ? ampm(row.outTime) : "…"}` : STATUS[row.status].label}
            {row.lateMinutes ? <span className="ml-1.5 font-medium text-warning">{row.lateMinutes} min late</span> : null}
            {row.earlyMinutes ? <span className="ml-1.5 font-medium text-warning">left {row.earlyMinutes} min early</span> : null}
          </span>
          {row.workedMinutes ? <span className="shrink-0 text-[11.5px] text-muted-foreground tabular-nums">{hours(row.workedMinutes)}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function SummaryStrip({ report }: { report: AttendanceReport }) {
  const s = report.summary;
  const cells = [
    { label: "Present", value: String(s.present), note: `of ${s.dueDays} working days` },
    { label: "Late", value: String(s.late), note: s.lateMinutes ? `${s.lateMinutes} min in all` : "On time", warn: s.late > 0 },
    { label: "Leave · half", value: `${s.leave} · ${s.half}`, note: "Days" },
    { label: "Absent", value: String(s.absent), note: "Days missed", warn: s.absent > 0 },
    { label: "Hours", value: hours(s.workedMinutes), note: s.earlyDays ? `${s.earlyDays} early exits` : "Punched in and out" },
  ];
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/60 ring-1 ring-border/60 sm:grid-cols-5 [&>*]:bg-card">
      {cells.map((cell) => (
        <div key={cell.label} className="min-w-0 px-3 py-2">
          <p className="truncate text-[11px] text-muted-foreground">{cell.label}</p>
          <p className={cn("truncate text-[17px] leading-tight font-semibold tabular-nums", cell.warn && "text-warning")}>{cell.value}</p>
          <p className="truncate text-[10.5px] text-muted-foreground">{cell.note}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * Everyone taps in and out. Each day is read against the person's shift (late, early, missed),
 * the owner sees the month for everyone, marks leave, and prints a salary slip.
 */
export function AttendanceScreen() {
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const [month, setMonth] = useState<string | null>(null);
  const [detail, setDetail] = useState<AttendanceReport | null>(null);
  const [slipFor, setSlipFor] = useState<string | null>(null);
  const data = useQuery(attendanceQuery(month));
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["attendance"] });
  const punch = useMutation({
    mutationFn: (action: "in" | "out") => opsApi.punch(action),
    onSuccess: async (day) => {
      await refresh();
      toast.success(day.outAt ? `Marked out at ${clock(day.outAt)}.` : `Marked in at ${clock(day.inAt)}.`);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save."),
  });
  const mark = useMutation({
    mutationFn: (input: { staffId: string; date: string; mark: AttendanceDay["mark"] }) => opsApi.markDay(input),
    onSuccess: refresh,
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save."),
  });

  const shownMonth = data.data?.month ?? month ?? "";
  const today = data.data?.today ?? "";
  const me = data.data?.me;
  const people = data.data?.people ?? [];
  const myReport = data.data?.report ?? null;
  const myToday = myReport?.today ?? null;
  const marks = new Map((data.data?.days ?? []).map((row) => [`${row.staffId}:${row.date}`, row.mark]));

  async function slip(staffId: string) {
    setSlipFor(staffId);
    try {
      await openSalarySlip(staffId, shownMonth);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not make the salary slip.");
    } finally {
      setSlipFor(null);
    }
  }

  const monthPicker = (
    <div className="flex items-center gap-1 rounded-xl bg-muted p-1">
      <button type="button" aria-label="Previous month" className="grid size-8 place-items-center rounded-lg hover:bg-card" onClick={() => setMonth(shiftMonth(shownMonth, -1))}>
        <ChevronLeft className="size-4" />
      </button>
      <span className="min-w-32 text-center text-[13px] font-semibold">{shownMonth ? monthLabel(shownMonth) : ""}</span>
      <button type="button" aria-label="Next month" className="grid size-8 place-items-center rounded-lg hover:bg-card disabled:opacity-40" disabled={!today || shownMonth >= today.slice(0, 7)} onClick={() => setMonth(shiftMonth(shownMonth, 1))}>
        <ChevronRight className="size-4" />
      </button>
    </div>
  );

  return (
    <Page>
      <h1 className="sr-only">Staff attendance</h1>

      {/* Today: punch in and out */}
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <UserCheck className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">Today, {session.data?.name ?? ""}</p>
          <p className="text-[12.5px] text-muted-foreground">
            {me?.inAt ? `In at ${clock(me.inAt)}${me.outAt ? ` · out at ${clock(me.outAt)}` : ""}` : "Not marked in yet"}
            {myToday?.shift ? ` · shift ${ampm(myToday.shift.start)}–${ampm(myToday.shift.end)}` : ""}
            {myToday?.lateMinutes ? <span className="ml-1 font-medium text-warning">· {myToday.lateMinutes} min late</span> : null}
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" className="h-11 flex-1 rounded-xl px-5 sm:flex-none" disabled={Boolean(me?.inAt) || punch.isPending} onClick={() => punch.mutate("in")}>
            <LogIn className="size-4" />
            Mark in
          </Button>
          <Button type="button" variant="outline" className="h-11 flex-1 rounded-xl px-5 sm:flex-none" disabled={!me?.inAt || Boolean(me?.outAt) || punch.isPending} onClick={() => punch.mutate("out")}>
            <LogOut className="size-4" />
            Mark out
          </Button>
        </div>
      </Card>

      {isOwner ? (
        <>
          <div className="grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-[20px] bg-border/60 ring-1 ring-border/60 lg:grid-cols-4 [&>*]:bg-card">
            {[
              { icon: Users, label: "Staff", value: people.length, note: "Doctors and reception" },
              { icon: UserCheck, label: "In today", value: people.filter((row) => row.today?.inTime).length, note: `${people.filter((row) => row.today?.status === "not_in").length} not in yet` },
              { icon: AlarmClock, label: "Late this month", value: people.reduce((sum, row) => sum + row.summary.late, 0), note: "Arrivals after shift + 10 min" },
              { icon: CalendarX2, label: "Absent this month", value: people.reduce((sum, row) => sum + row.summary.absent, 0), note: "Working days missed" },
            ].map((cell) => (
              <div key={cell.label} className="flex min-w-0 items-center gap-3 px-4 py-3">
                <span className="hidden size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground/70 sm:grid">
                  <cell.icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] text-muted-foreground">{cell.label}</p>
                  {data.isPending ? <Skeleton className="my-1 h-5 w-10" /> : <p className="text-[20px] leading-tight font-semibold tabular-nums">{cell.value}</p>}
                  <p className="truncate text-[11px] text-muted-foreground">{cell.note}</p>
                </div>
              </div>
            ))}
          </div>

          <Card className="p-0 sm:p-0">
            <div className="flex flex-col gap-3 border-b border-border/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <h2 className="text-[15px] font-semibold">Month register</h2>
                <p className="text-[12px] text-muted-foreground">Read against each person&apos;s shift. Tap a day to mark it; tap a name for their month and pay.</p>
              </div>
              {monthPicker}
            </div>
            <div className="px-4 pt-3 sm:px-5">
              <Legend />
            </div>
            {data.isPending ? (
              <div className="p-4">
                <Skeleton className="h-40 rounded-2xl" />
              </div>
            ) : people.length ? (
              <div className="overflow-x-auto pb-2">
                <table className="mt-2 w-full border-separate border-spacing-0 text-[12px]">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="sticky left-0 z-10 min-w-40 bg-card px-4 py-2 text-left font-medium sm:px-5">Staff</th>
                      <th className="px-2 py-2 text-center font-medium">P</th>
                      <th className="px-2 py-2 text-center font-medium">Late</th>
                      <th className="px-2 py-2 text-center font-medium">A</th>
                      {(people[0]?.days ?? []).map((day) => (
                        <th key={day.date} className={cn("min-w-6 px-px py-2 text-center text-[11px] font-medium", day.date === today && "text-primary", (day.weekday === 0 || day.weekday === 6) && "text-muted-foreground/60")}>
                          {Number(day.date.slice(8))}
                        </th>
                      ))}
                      <th className="bg-card px-4 py-2 text-right font-medium lg:sticky lg:right-0 lg:z-10">Pay</th>
                    </tr>
                  </thead>
                  <tbody>
                    {people.map((person) => (
                      <tr key={person.staffId}>
                        <td className="sticky left-0 z-10 border-t border-border/60 bg-card px-4 py-2 sm:px-5">
                          <button type="button" onClick={() => setDetail(person)} className="block max-w-44 text-left">
                            <span className="block truncate font-semibold text-foreground hover:text-primary">{person.name}</span>
                            <span className="block truncate text-[11px] text-muted-foreground">
                              {person.role === "receptionist" ? "Reception" : person.role === "doctor" ? "Doctor" : person.role} · {person.shiftLabel}
                            </span>
                          </button>
                        </td>
                        <td className="border-t border-border/60 px-2 text-center font-semibold tabular-nums">{person.summary.present}</td>
                        <td className={cn("border-t border-border/60 px-2 text-center tabular-nums", person.summary.late && "font-semibold text-warning")}>{person.summary.late}</td>
                        <td className={cn("border-t border-border/60 px-2 text-center tabular-nums", person.summary.absent && "font-semibold text-destructive")}>{person.summary.absent}</td>
                        {person.days.map((day) => {
                          const stored = marks.get(`${person.staffId}:${day.date}`);
                          const next = CYCLE[(CYCLE.indexOf(stored ?? "absent") + 1) % CYCLE.length]!;
                          const style = STATUS[day.status];
                          return (
                            <td key={day.date} className="border-t border-border/60 px-px py-1 text-center">
                              <button
                                type="button"
                                disabled={day.date > today || mark.isPending}
                                title={dayTitle(day)}
                                onClick={() => mark.mutate({ staffId: person.staffId, date: day.date, mark: stored ? next : "present" })}
                                className={cn("mx-auto grid size-[22px] place-items-center rounded-md text-[9.5px] font-bold transition-colors hover:ring-1 hover:ring-border disabled:hover:ring-0", style.cell)}
                              >
                                {style.short || "·"}
                              </button>
                            </td>
                          );
                        })}
                        <td className="border-t border-border/60 bg-card px-4 text-right whitespace-nowrap lg:sticky lg:right-0 lg:z-10">
                          {person.pay ? (
                            <button
                              type="button"
                              onClick={() => slip(person.staffId)}
                              disabled={slipFor === person.staffId}
                              title="Open the salary slip"
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-semibold text-primary ring-1 ring-border hover:bg-muted disabled:opacity-50"
                            >
                              <FileText className="size-3.5" />
                              {rupees(person.pay.net)}
                            </button>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">{person.role === "doctor" ? "Share in Revenue" : "No salary"}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">No staff yet.</p>
            )}
          </Card>
        </>
      ) : (
        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[15px] font-semibold">My month</h2>
              <p className="text-[12px] text-muted-foreground">{myReport ? `Shift: ${myReport.shiftLabel}. Late counts after 10 minutes.` : ""}</p>
            </div>
            {monthPicker}
          </div>
          {myReport ? (
            <>
              <SummaryStrip report={myReport} />
              <MonthList report={myReport} />
            </>
          ) : data.isPending ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : (
            <p className="py-6 text-center text-[13px] text-muted-foreground">Nothing to show.</p>
          )}
        </Card>
      )}

      <Modal open={Boolean(detail)} placement="right" title={detail ? `${detail.name} · ${monthLabel(shownMonth)}` : ""} description={detail ? `Shift: ${detail.shiftLabel}. Late counts after 10 minutes.` : undefined} onClose={() => setDetail(null)}>
        {detail ? (
          <div className="flex flex-col gap-4">
            <SummaryStrip report={detail} />
            {detail.pay ? (
              <div className="rounded-xl bg-muted/40 p-3 text-[12.5px]">
                <div className="flex justify-between">
                  <span>Monthly salary</span>
                  <span className="font-medium tabular-nums">{rupees(detail.pay.salary)}</span>
                </div>
                {detail.pay.lines.map((line) => (
                  <div key={line.label} className="flex justify-between text-destructive">
                    <span>
                      {line.label} ({line.days})
                    </span>
                    <span className="tabular-nums">−{rupees(line.amount)}</span>
                  </div>
                ))}
                <div className="mt-1.5 flex justify-between border-t border-border/70 pt-1.5 font-semibold">
                  <span>Net pay</span>
                  <span className="tabular-nums">{rupees(detail.pay.net)}</span>
                </div>
                <Button type="button" variant="outline" className="mt-3 h-9 w-full gap-1.5 rounded-lg" loading={slipFor === detail.staffId} onClick={() => slip(detail.staffId)}>
                  <FileText className="size-4" />
                  Salary slip PDF
                </Button>
              </div>
            ) : null}
            <MonthList report={detail} />
          </div>
        ) : null}
      </Modal>
    </Page>
  );
}
