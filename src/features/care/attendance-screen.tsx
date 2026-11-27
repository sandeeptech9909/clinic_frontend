"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { attendanceQuery, opsApi, type AttendanceDay } from "@/api/care/care.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { EmptyNote, PanelHead, StatCard } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarX2, ChevronLeft, ChevronRight, Clock, LogIn, LogOut, UserCheck, Users } from "lucide-react";
import { useState } from "react";

const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—");
const monthLabel = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const shiftMonth = (month: string, by: number) => {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + by);
  return date.toISOString().slice(0, 7);
};
const MARKS: Array<{ value: AttendanceDay["mark"]; label: string }> = [
  { value: "present", label: "P" },
  { value: "half", label: "½" },
  { value: "leave", label: "L" },
  { value: "absent", label: "A" },
];
const MARK_STYLE: Record<AttendanceDay["mark"], string> = {
  present: "bg-success/15 text-success",
  half: "bg-info/15 text-info",
  leave: "bg-warning/15 text-warning",
  absent: "bg-destructive/15 text-destructive",
};

/** Everyone taps in and out; the owner sees the month and marks leave or absence. */
export function AttendanceScreen() {
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const [month, setMonth] = useState<string | null>(null);
  const data = useQuery(attendanceQuery(month));
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["attendance"] });
  const punch = useMutation({
    mutationFn: (action: "in" | "out") => opsApi.punch(action),
    onSuccess: async (day) => {
      await refresh();
      toast.success(day.outAt ? `Marked out at ${time(day.outAt)}.` : `Marked in at ${time(day.inAt)}.`);
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save."),
  });
  const mark = useMutation({
    mutationFn: (input: { staffId: string; date: string; mark: AttendanceDay["mark"] }) => opsApi.markDay(input),
    onSuccess: refresh,
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save."),
  });

  const shownMonth = data.data?.month ?? month ?? "";
  const me = data.data?.me;
  const days = shownMonth ? Array.from({ length: new Date(Date.UTC(Number(shownMonth.slice(0, 4)), Number(shownMonth.slice(5, 7)), 0)).getUTCDate() }, (_, i) => `${shownMonth}-${String(i + 1).padStart(2, "0")}`) : [];
  const byKey = new Map((data.data?.days ?? []).map((row) => [`${row.staffId}:${row.date}`, row]));
  const today = data.data?.today ?? "";

  return (
    <Page>
      <h1 className="sr-only">Staff attendance</h1>
      <section className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <PanelHead icon={UserCheck} title={`Today, ${session.data?.name ?? ""}`} hint={me?.inAt ? `In at ${time(me.inAt)}${me.outAt ? ` · out at ${time(me.outAt)}` : ""}` : "Not marked in yet"} />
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
      </section>

      {isOwner ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard icon={Users} label="Staff" value={data.data?.people.length} loading={data.isPending} hint="Owner, doctors, reception" />
            <StatCard icon={UserCheck} tone="good" label="In today" value={data.data?.people.filter((row) => row.today?.inAt).length} loading={data.isPending} hint={today} />
            <StatCard icon={CalendarX2} tone="warn" label="Leave this month" value={data.data?.people.reduce((sum, row) => sum + row.leave, 0)} loading={data.isPending} hint="Days" />
            <StatCard icon={Clock} label="Absent this month" value={data.data?.people.reduce((sum, row) => sum + row.absent, 0)} loading={data.isPending} hint="Days" />
          </div>
          <section className="rounded-2xl border border-border/60 bg-card shadow-card">
            <PanelHead
              icon={Users}
              title="Month register"
              hint="Tap a day to mark P, ½, L or A"
              className="border-b border-border/60 p-4 sm:px-5"
              action={
                <div className="flex items-center gap-1 rounded-xl border border-border/70 p-1">
                  <button type="button" aria-label="Previous month" className="grid size-8 place-items-center rounded-lg hover:bg-muted" onClick={() => setMonth(shiftMonth(shownMonth, -1))}>
                    <ChevronLeft className="size-4" />
                  </button>
                  <span className="min-w-32 text-center text-sm font-semibold">{shownMonth ? monthLabel(shownMonth) : ""}</span>
                  <button type="button" aria-label="Next month" className="grid size-8 place-items-center rounded-lg hover:bg-muted disabled:opacity-40" disabled={shownMonth >= today.slice(0, 7)} onClick={() => setMonth(shiftMonth(shownMonth, 1))}>
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              }
            />
            {data.isPending ? (
              <div className="p-4">
                <Skeleton className="h-40 rounded-2xl" />
              </div>
            ) : data.data?.people.length ? (
              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-0 text-xs">
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-10 min-w-36 bg-card px-4 py-2 text-left font-semibold text-muted-foreground">Staff</th>
                      <th className="px-2 py-2 text-center font-semibold text-muted-foreground">P</th>
                      <th className="px-2 py-2 text-center font-semibold text-muted-foreground">L</th>
                      {days.map((date) => (
                        <th key={date} className={cn("min-w-8 px-0.5 py-2 text-center font-medium text-muted-foreground", date === today && "text-primary")}>
                          {Number(date.slice(8))}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.data.people.map((person) => (
                      <tr key={person.staffId} className="border-t border-border/60">
                        <td className="sticky left-0 z-10 bg-card px-4 py-2">
                          <p className="truncate font-semibold text-foreground">{person.name}</p>
                          <p className="capitalize text-muted-foreground">{person.role === "receptionist" ? "reception" : person.role}</p>
                        </td>
                        <td className="px-2 text-center font-semibold tabular-nums">{person.present}</td>
                        <td className="px-2 text-center tabular-nums">{person.leave}</td>
                        {days.map((date) => {
                          const row = byKey.get(`${person.staffId}:${date}`);
                          const future = date > today;
                          const next = MARKS[(MARKS.findIndex((item) => item.value === row?.mark) + 1) % MARKS.length]!;
                          return (
                            <td key={date} className="px-0.5 py-1 text-center">
                              <button
                                type="button"
                                disabled={future || mark.isPending}
                                title={row ? `${row.mark}${row.inAt ? ` · in ${time(row.inAt)}` : ""}${row.outAt ? ` · out ${time(row.outAt)}` : ""}` : "Not marked"}
                                onClick={() => mark.mutate({ staffId: person.staffId, date, mark: row ? next.value : "present" })}
                                className={cn(
                                  "grid size-7 place-items-center rounded-md text-[11px] font-bold transition-colors disabled:opacity-30",
                                  row ? MARK_STYLE[row.mark] : "bg-muted/60 text-muted-foreground/50 hover:bg-muted",
                                )}
                              >
                                {row ? MARKS.find((item) => item.value === row.mark)!.label : "·"}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyNote icon={Users} title="No staff yet" />
            )}
          </section>
        </>
      ) : (
        <section className="rounded-2xl border border-border/60 bg-card p-4 shadow-card sm:p-5">
          <PanelHead icon={Clock} title="My month" hint={shownMonth ? monthLabel(shownMonth) : ""} />
          <ul className="mt-3 divide-y divide-border/60">
            {(data.data?.days ?? []).map((row) => (
              <li key={row.date} className="flex items-center justify-between py-2 text-sm">
                <span>{new Date(`${row.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</span>
                <span className="text-muted-foreground tabular-nums">
                  {time(row.inAt)} – {time(row.outAt)}
                </span>
                <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize", MARK_STYLE[row.mark])}>{row.mark}</span>
              </li>
            ))}
            {data.data && data.data.days.length === 0 ? <EmptyNote icon={Clock} title="No days marked this month" /> : null}
          </ul>
        </section>
      )}
    </Page>
  );
}
