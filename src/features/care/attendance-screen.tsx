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
import { useIsNarrow } from "@/lib/use-is-mobile";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlarmClock, CalendarX2, ChevronLeft, ChevronRight, FileText, LogIn, LogOut, UserCheck, Users } from "lucide-react";
import { useState } from "react";

const clock = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      })
    : "—";
const ampm = (hhmm: string | null) => {
  if (!hhmm) return "—";
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
/** Minutes as "2h 10m", or "45 min" when short and under an hour. */
const hours = (minutes: number, short = false) => (short && minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ""}`);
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
  absent: {
    short: "A",
    label: "Absent",
    cell: "bg-destructive/15 text-destructive",
  },
  off: { short: "–", label: "Day off", cell: "text-muted-foreground/40" },
  holiday: {
    short: "H",
    label: "Clinic closed",
    cell: "text-muted-foreground/60",
  },
  upcoming: { short: "", label: "Coming", cell: "text-muted-foreground/30" },
  not_in: {
    short: "?",
    label: "Not in yet",
    cell: "bg-muted text-muted-foreground",
  },
  unmarked: {
    short: "",
    label: "Not marked",
    cell: "bg-muted/50 text-muted-foreground/50",
  },
};
const MARKS: Array<{
  mark: AttendanceDay["mark"];
  label: string;
  hint: string;
}> = [
  { mark: "present", label: "Present", hint: "Came in for the day" },
  { mark: "half", label: "Half day", hint: "Worked part of the shift" },
  { mark: "leave", label: "Leave", hint: "Took the day off with notice" },
  { mark: "absent", label: "Absent", hint: "Did not come in" },
];

/** A shift that runs all day says nothing useful; a timed one reads in am/pm. */
function shiftRange(shift: AttendanceRow["shift"]) {
  if (!shift || (shift.start === "00:00" && shift.end === "23:59")) return null;
  return `${ampm(shift.start)}–${ampm(shift.end)}`;
}
const shiftName = (label: string) => label.replace(/^(\d{2}:\d{2})–(\d{2}:\d{2})$/, (_, a: string, b: string) => `${ampm(a)}–${ampm(b)}`);
const roleName = (role: string) => (role === "receptionist" ? "Reception" : role === "doctor" ? "Doctor" : role === "owner" ? "Owner" : role);

function dayTitle(row: AttendanceRow) {
  return [
    `${dayLabel(row.date)}: ${STATUS[row.status].label}`,
    shiftRange(row.shift) ? `shift ${shiftRange(row.shift)}` : null,
    row.inTime ? `in ${ampm(row.inTime)}` : null,
    row.outTime ? `out ${ampm(row.outTime)}` : null,
    row.lateMinutes ? `${hours(row.lateMinutes, true)} late` : null,
    row.earlyMinutes ? `left ${hours(row.earlyMinutes, true)} early` : null,
    row.note,
  ]
    .filter(Boolean)
    .join(" · ");
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11.5px] text-muted-foreground">
      {(["present", "late", "half", "leave", "absent", "not_in", "holiday"] as const).map((key) => (
        <span key={key} className="inline-flex items-center gap-1.5">
          <span className={cn("grid h-[18px] min-w-[18px] place-items-center rounded px-0.5 text-[10px] font-bold", STATUS[key].cell)}>{STATUS[key].short}</span>
          {STATUS[key].label}
        </span>
      ))}
    </div>
  );
}

function StatusChip({ status }: { status: AttendanceRow["status"] }) {
  return <span className={cn("grid h-6 min-w-7 shrink-0 place-items-center rounded-md px-1 text-[11px] font-bold", STATUS[status].cell)}>{STATUS[status].short || "·"}</span>;
}

/** One person's month as a list (their own view, and the owner's detail, where a day can be changed). */
function MonthList({ report, onPick }: { report: AttendanceReport; onPick?: (row: AttendanceRow) => void }) {
  const rows = report.days.filter((row) => row.status !== "upcoming" && row.status !== "off");
  return (
    <ul className="divide-y divide-border/60">
      {rows.length === 0 ? <li className="py-6 text-center text-[13px] text-muted-foreground">Nothing yet this month.</li> : null}
      {[...rows].reverse().map((row) => {
        const body = (
          <>
            <span className="w-24 shrink-0 font-medium">{dayLabel(row.date)}</span>
            <StatusChip status={row.status} />
            <span className="min-w-0 flex-1 text-muted-foreground tabular-nums">
              {row.inTime ? `${ampm(row.inTime)} – ${row.outTime ? ampm(row.outTime) : "still in"}` : STATUS[row.status].label}
              {row.lateMinutes ? <span className="ml-1.5 font-medium text-warning">{hours(row.lateMinutes, true)} late</span> : null}
              {row.earlyMinutes ? <span className="ml-1.5 font-medium text-warning">left {hours(row.earlyMinutes, true)} early</span> : null}
            </span>
            {row.workedMinutes ? <span className="shrink-0 text-[12px] text-muted-foreground tabular-nums">{hours(row.workedMinutes)}</span> : null}
            {onPick ? <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" /> : null}
          </>
        );
        return (
          <li key={row.date}>
            {onPick ? (
              <button
                type="button"
                onClick={() => onPick(row)}
                aria-label={`Change ${dayLabel(row.date)}`}
                className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left text-[13px] hover:bg-muted/50"
              >
                {body}
              </button>
            ) : (
              <div className="flex items-center gap-3 py-2.5 text-[13px]">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function SummaryStrip({ report }: { report: AttendanceReport }) {
  const s = report.summary;
  const cells = [
    {
      label: "Present",
      value: String(s.present),
      note: `of ${s.dueDays} working ${s.dueDays === 1 ? "day" : "days"}`,
    },
    {
      label: "Late",
      value: String(s.late),
      note: s.lateMinutes ? `${hours(s.lateMinutes, true)} in all` : "Always on time",
      warn: s.late > 0,
    },
    {
      label: "Leave",
      value: String(s.leave),
      note: s.half ? `+ ${s.half} half ${s.half === 1 ? "day" : "days"}` : "No half days",
    },
    {
      label: "Absent",
      value: String(s.absent),
      note: s.absent ? "Days missed" : "None missed",
      bad: s.absent > 0,
    },
    {
      label: "Hours",
      value: hours(s.workedMinutes),
      note: s.earlyDays ? `${s.earlyDays} early ${s.earlyDays === 1 ? "exit" : "exits"}` : "Time at work",
    },
  ];
  return (
    <div className="@container">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/60 ring-1 ring-border/60 @lg:grid-cols-5 [&>*]:bg-card [&>*:last-child]:col-span-2 @lg:[&>*:last-child]:col-span-1">
        {cells.map((cell) => (
          <div key={cell.label} className="min-w-0 px-3 py-2.5">
            <p className="truncate text-[12px] text-muted-foreground">{cell.label}</p>
            <p className={cn("truncate text-[18px] leading-tight font-semibold tabular-nums", cell.warn && "text-warning", cell.bad && "text-destructive")}>{cell.value}</p>
            <p className="truncate text-[11.5px] text-muted-foreground">{cell.note}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Everyone taps in and out. Each day is read against the person's shift (late, early, missed),
 * the owner sees the month for everyone, changes a day, and prints a salary slip.
 */
export function AttendanceScreen() {
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const isDoctor = session.data?.role === "doctor";
  const narrow = useIsNarrow();
  const [month, setMonth] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [picked, setPicked] = useState<{
    staffId: string;
    date: string;
  } | null>(null);
  const [slipFor, setSlipFor] = useState<string | null>(null);
  const data = useQuery({
    ...attendanceQuery(month),
    placeholderData: keepPreviousData,
  });
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["attendance"] });
  const punch = useMutation({
    mutationFn: (action: "in" | "out") => opsApi.punch(action),
    onSuccess: async (day) => {
      await refresh();
      // A doctor's Mark in / out also turns duty on / off: the sidebar and desk follow.
      if (isDoctor) await invalidateDoctorRosterQueries(queryClient);
      const what = day.outAt ? `Marked out at ${clock(day.outAt)}` : `Marked in at ${clock(day.inAt)}`;
      toast.success(isDoctor ? `${what}. You are ${day.outAt ? "off" : "on"} duty.` : `${what}.`);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save."),
  });
  const mark = useMutation({
    mutationFn: (input: { staffId: string; date: string; mark: AttendanceDay["mark"] }) => opsApi.markDay(input),
    onSuccess: async (_day, input) => {
      await refresh();
      setPicked(null);
      toast.success(`${MARKS.find((item) => item.mark === input.mark)?.label} saved for ${dayLabel(input.date)}.`);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save."),
  });

  const shownMonth = data.data?.month ?? month ?? "";
  const today = data.data?.today ?? "";
  const me = data.data?.me;
  const people = data.data?.people ?? [];
  const myReport = data.data?.report ?? null;
  const myToday = isOwner ? (people.find((row) => row.staffId === session.data?.id)?.today ?? null) : (myReport?.today ?? null);
  const myShift = shiftRange(myToday?.shift ?? null);
  const marks = new Map((data.data?.days ?? []).map((row) => [`${row.staffId}:${row.date}`, row.mark]));
  // Looked up on every render, so the drawer shows a changed day at once.
  const detail = detailId ? (people.find((row) => row.staffId === detailId) ?? null) : null;
  const pickedPerson = picked ? people.find((row) => row.staffId === picked.staffId) : undefined;
  const pickedRow = pickedPerson?.days.find((row) => row.date === picked?.date);
  const pickedMark = picked ? (marks.get(`${picked.staffId}:${picked.date}`) ?? fromStatus(pickedRow?.status)) : null;
  const inToday = people.filter((row) => row.today?.inTime).length;
  const notIn = people.filter((row) => row.today?.status === "not_in").length;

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
    <div className="flex w-full items-center justify-between gap-1 rounded-xl bg-muted p-1 sm:w-auto">
      <button type="button" aria-label="Previous month" className="grid size-9 place-items-center rounded-lg hover:bg-card" onClick={() => setMonth(shiftMonth(shownMonth, -1))}>
        <ChevronLeft className="size-4" />
      </button>
      <span className="min-w-36 text-center text-[13.5px] font-semibold">{shownMonth ? monthLabel(shownMonth) : ""}</span>
      <button
        type="button"
        aria-label="Next month"
        className="grid size-9 place-items-center rounded-lg hover:bg-card disabled:opacity-40"
        disabled={!today || shownMonth >= today.slice(0, 7)}
        onClick={() => setMonth(shiftMonth(shownMonth, 1))}
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  );

  const payButton = (person: AttendanceReport) =>
    person.pay ? (
      <button
        type="button"
        onClick={() => slip(person.staffId)}
        disabled={slipFor === person.staffId}
        title="Open the salary slip"
        aria-label={`Salary slip for ${person.name}, ${rupees(person.pay.net)}`}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-semibold text-primary ring-1 ring-border hover:bg-muted disabled:opacity-50"
      >
        <FileText className="size-3.5" />
        {rupees(person.pay.net)}
      </button>
    ) : (
      <span className="text-[12px] text-muted-foreground">{person.role === "doctor" ? "Paid by share" : "No salary set"}</span>
    );

  return (
    <Page>
      <h1 className="sr-only">Staff attendance</h1>

      {/* Today: punch in and out */}
      <Card className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:p-5">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", me?.inAt && !me.outAt ? "bg-success/12 text-success" : "bg-primary/10 text-primary")}>
          <UserCheck className="size-5" />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <p className="truncate text-[15px] font-semibold">{session.data?.name ? `Today, ${session.data.name}` : "Today"}</p>
          <p className="text-[13px] text-muted-foreground">
            {me?.inAt ? (me.outAt ? `In at ${clock(me.inAt)} · out at ${clock(me.outAt)}` : `In since ${clock(me.inAt)}`) : "Not marked in yet"}
            {myShift ? ` · shift ${myShift}` : ""}
            {myToday?.lateMinutes ? <span className="font-medium text-warning"> · {hours(myToday.lateMinutes, true)} late</span> : null}
          </p>
          {isDoctor ? (
            <p className="mt-0.5 text-[12px] text-muted-foreground">Mark in also puts you on duty; Mark out takes you off. Set your weekly hours and leave in Settings.</p>
          ) : null}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <Button type="button" className="h-11 flex-1 rounded-xl px-5 sm:flex-none" disabled={Boolean(me?.inAt) || punch.isPending} onClick={() => punch.mutate("in")}>
            <LogIn className="size-4" />
            Mark in
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 flex-1 rounded-xl px-5 sm:flex-none"
            disabled={!me?.inAt || Boolean(me?.outAt) || punch.isPending}
            onClick={() => punch.mutate("out")}
          >
            <LogOut className="size-4" />
            Mark out
          </Button>
        </div>
      </Card>

      {isOwner ? (
        <>
          <div className="grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/60 ring-1 ring-border/60 lg:grid-cols-4 [&>*]:bg-card">
            {[
              {
                icon: Users,
                label: "Staff",
                value: people.length,
                note: "Doctors and reception",
              },
              {
                icon: UserCheck,
                label: "In today",
                value: inToday,
                note: notIn ? `${notIn} not in yet` : "Everyone due is in",
              },
              {
                icon: AlarmClock,
                label: "Late this month",
                value: people.reduce((sum, row) => sum + row.summary.late, 0),
                note: "Over 10 min after shift start",
              },
              {
                icon: CalendarX2,
                label: "Absent this month",
                value: people.reduce((sum, row) => sum + row.summary.absent, 0),
                note: "Working days missed",
              },
            ].map((cell) => (
              <div key={cell.label} className="flex min-w-0 items-center gap-3 px-4 py-3">
                <span className="hidden size-9 shrink-0 place-items-center rounded-lg bg-muted text-foreground/70 sm:grid">
                  <cell.icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[12px] text-muted-foreground">{cell.label}</p>
                  {data.isPending ? <Skeleton className="my-1 h-5 w-10" /> : <p className="text-[20px] leading-tight font-semibold tabular-nums">{cell.value}</p>}
                  <p className="truncate text-[11.5px] text-muted-foreground">{cell.note}</p>
                </div>
              </div>
            ))}
          </div>

          <Card className="p-0 sm:p-0">
            <div className="flex flex-col gap-3 border-b border-border/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <h2 className="text-[15px] font-semibold">Month register</h2>
                <p className="text-[12.5px] text-muted-foreground">
                  {narrow ? "Tap a person to see their days, change one, or open the salary slip." : "Click a day to change it. Click a name for the month and pay."}
                </p>
              </div>
              {monthPicker}
            </div>
            {data.isPending ? (
              <div className="p-4">
                <Skeleton className="h-40 rounded-2xl" />
              </div>
            ) : !people.length ? (
              <p className="px-5 py-10 text-center text-[13px] text-muted-foreground">No staff yet. Add people in Staff.</p>
            ) : narrow ? (
              <ul className="divide-y divide-border/60">
                {people.map((person) => (
                  <li key={person.staffId} className="flex items-center gap-3 px-4 py-3">
                    <button type="button" onClick={() => setDetailId(person.staffId)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Open ${person.name}'s month`}>
                      {person.today ? <StatusChip status={person.today.status} /> : <StatusChip status="off" />}
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-semibold">{person.name}</span>
                        <span className="block truncate text-[12px] text-muted-foreground">
                          {roleName(person.role)} · {shiftName(person.shiftLabel)}
                        </span>
                        <span className="mt-0.5 block text-[12px] tabular-nums">
                          <span className="text-success">{person.summary.present} present</span>
                          <span className="text-muted-foreground"> · </span>
                          <span className={person.summary.late ? "text-warning" : "text-muted-foreground"}>{person.summary.late} late</span>
                          <span className="text-muted-foreground"> · </span>
                          <span className={person.summary.absent ? "font-medium text-destructive" : "text-muted-foreground"}>{person.summary.absent} absent</span>
                        </span>
                      </span>
                    </button>
                    <div className="shrink-0">{payButton(person)}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <div className="px-5 pt-3">
                  <Legend />
                </div>
                <div className="overflow-x-auto pb-2">
                  <table className="mt-2 w-full border-separate border-spacing-0 text-[12.5px]">
                    <thead>
                      <tr className="text-muted-foreground">
                        <th className="sticky left-0 z-10 min-w-40 bg-card px-5 py-2 text-left font-medium">Staff</th>
                        <th className="px-2 py-2 text-center font-medium" title="Present">
                          P
                        </th>
                        <th className="px-2 py-2 text-center font-medium">Late</th>
                        <th className="px-2 py-2 text-center font-medium" title="Absent">
                          A
                        </th>
                        {(people[0]?.days ?? []).map((day) => (
                          <th
                            key={day.date}
                            className={cn(
                              "min-w-[26px] px-px py-2 text-center text-[11px] font-medium tabular-nums",
                              day.date === today && "text-primary",
                              (day.weekday === 0 || day.weekday === 6) && "text-muted-foreground/60",
                            )}
                          >
                            {day.date === today ? <span className="rounded bg-primary/10 px-1 py-0.5 font-semibold">{Number(day.date.slice(8))}</span> : Number(day.date.slice(8))}
                          </th>
                        ))}
                        <th className="sticky right-0 z-10 bg-card px-4 py-2 text-right font-medium shadow-[-10px_0_10px_-10px_rgba(0,0,0,0.18)]">Pay</th>
                      </tr>
                    </thead>
                    <tbody>
                      {people.map((person) => (
                        <tr key={person.staffId}>
                          <td className="sticky left-0 z-10 border-t border-border/60 bg-card px-5 py-2">
                            <button type="button" onClick={() => setDetailId(person.staffId)} className="group block max-w-48 text-left">
                              <span className="block truncate font-semibold text-foreground group-hover:text-primary">{person.name}</span>
                              <span className="block truncate text-[11.5px] text-muted-foreground">
                                {roleName(person.role)} · {shiftName(person.shiftLabel)}
                              </span>
                            </button>
                          </td>
                          <td className="border-t border-border/60 px-2 text-center font-semibold tabular-nums">{person.summary.present}</td>
                          <td className={cn("border-t border-border/60 px-2 text-center tabular-nums", person.summary.late && "font-semibold text-warning")}>{person.summary.late}</td>
                          <td className={cn("border-t border-border/60 px-2 text-center tabular-nums", person.summary.absent && "font-semibold text-destructive")}>{person.summary.absent}</td>
                          {person.days.map((day) => (
                            <td key={day.date} className="border-t border-border/60 px-px py-1 text-center">
                              <button
                                type="button"
                                disabled={day.date > today}
                                title={dayTitle(day)}
                                aria-label={`${person.name}, ${dayTitle(day)}`}
                                onClick={() =>
                                  setPicked({
                                    staffId: person.staffId,
                                    date: day.date,
                                  })
                                }
                                className={cn(
                                  "mx-auto grid size-6 place-items-center rounded-md text-[10px] font-bold transition-colors hover:ring-2 hover:ring-primary/40 disabled:hover:ring-0",
                                  STATUS[day.status].cell,
                                  day.date === today && "ring-1 ring-primary/40",
                                )}
                              >
                                {STATUS[day.status].short || "·"}
                              </button>
                            </td>
                          ))}
                          <td className="sticky right-0 z-10 border-t border-border/60 bg-card px-4 text-right whitespace-nowrap shadow-[-10px_0_10px_-10px_rgba(0,0,0,0.18)]">{payButton(person)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Card>
        </>
      ) : (
        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[15px] font-semibold">My month</h2>
              <p className="text-[12.5px] text-muted-foreground">{myReport ? `Shift: ${shiftName(myReport.shiftLabel)}. Late counts after 10 minutes.` : ""}</p>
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

      <Modal
        open={Boolean(detail)}
        placement="right"
        title={detail ? detail.name : ""}
        description={detail ? `${monthLabel(shownMonth)} · ${roleName(detail.role)} · Shift: ${shiftName(detail.shiftLabel)}. Late counts after 10 minutes.` : undefined}
        onClose={() => setDetailId(null)}
      >
        {detail ? (
          <div className="flex flex-col gap-4">
            <SummaryStrip report={detail} />
            {detail.pay ? (
              <div className="rounded-xl bg-muted/40 p-3 text-[13px]">
                <div className="flex justify-between">
                  <span>Monthly salary</span>
                  <span className="font-medium tabular-nums">{rupees(detail.pay.salary)}</span>
                </div>
                {detail.pay.lines.map((line) => (
                  <div key={line.label} className="flex justify-between text-destructive">
                    <span>
                      {line.label} ({line.days} {line.days === 1 ? "day" : "days"})
                    </span>
                    <span className="tabular-nums">−{rupees(line.amount)}</span>
                  </div>
                ))}
                <div className="mt-1.5 flex justify-between border-t border-border/70 pt-1.5 font-semibold">
                  <span>Net pay</span>
                  <span className="tabular-nums">{rupees(detail.pay.net)}</span>
                </div>
                <Button type="button" variant="outline" className="mt-3 h-10 w-full gap-1.5 rounded-lg" loading={slipFor === detail.staffId} onClick={() => slip(detail.staffId)}>
                  <FileText className="size-4" />
                  Salary slip (PDF)
                </Button>
              </div>
            ) : (
              <p className="rounded-xl bg-muted/40 p-3 text-[12.5px] text-muted-foreground">
                {detail.role === "doctor" ? "Doctors are paid by their share of fees. See Revenue → Reports." : "No monthly salary is set. Add one in Staff to get a salary slip."}
              </p>
            )}
            <div>
              <p className="mb-1 text-[12.5px] font-medium text-muted-foreground">Days · tap one to change it</p>
              <MonthList report={detail} onPick={(row) => setPicked({ staffId: detail.staffId, date: row.date })} />
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(picked && pickedPerson)}
        title={pickedPerson && picked ? `${pickedPerson.name} · ${dayLabel(picked.date)}` : ""}
        description={pickedRow ? dayTitle(pickedRow).split(" · ").slice(1).join(" · ") || "No punch in or out this day." : undefined}
        onClose={() => setPicked(null)}
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {MARKS.map((item) => {
            const on = pickedMark === item.mark;
            return (
              <button
                key={item.mark}
                type="button"
                aria-pressed={on}
                disabled={mark.isPending}
                onClick={() =>
                  picked &&
                  mark.mutate({
                    staffId: picked.staffId,
                    date: picked.date,
                    mark: item.mark,
                  })
                }
                className={cn(
                  "flex items-center gap-3 rounded-xl p-3 text-left ring-1 transition-colors disabled:opacity-60",
                  on ? "bg-primary/8 ring-2 ring-primary" : "ring-border hover:bg-muted/60",
                )}
              >
                <StatusChip status={item.mark} />
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold">{item.label}</span>
                  <span className="block text-[12px] text-muted-foreground">{item.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-[12px] text-muted-foreground">Leave and absent days change the salary slip for this month.</p>
      </Modal>
    </Page>
  );
}

/** What the day already counts as, when nobody has marked it by hand. */
function fromStatus(status: AttendanceRow["status"] | undefined): AttendanceDay["mark"] | null {
  if (status === "present" || status === "late") return "present";
  if (status === "half" || status === "leave" || status === "absent") return status;
  return null;
}
