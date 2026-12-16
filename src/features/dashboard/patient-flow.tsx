"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { updateAppointmentStatus } from "@/api/queue/queue.api";
import { ArrowUpRight, Check, Clock3, LogIn, Stethoscope } from "lucide-react";
import { Avatar } from "../messages/chat-list";
import type { PatientRowItem } from "./dashboard-live-table";

export function PatientFlow({ patients, openQueue, openDoctor }: {
  patients: PatientRowItem[];
  openQueue?: (id: string) => void;
  openDoctor?: (id: string) => void;
}) {
  const client = useQueryClient();
  const checkIn = useMutation({
    mutationFn: (id: string) => updateAppointmentStatus(id, "arrived", "booked"),
    onSettled: () => invalidateDeskQueries(client, "dashboard-overview"),
  });
  const groups = [
    { title: "Expected", color: "bg-slate-400", rows: patients.filter(p => p.stage === "waiting" && p.status === "booked"), empty: "No more arrivals expected" },
    { title: "Waiting room", color: "bg-amber-500", rows: patients.filter(p => p.stage === "waiting" && p.status !== "booked"), empty: "No patients waiting" },
    { title: "In consultation", color: "bg-sky-500", rows: patients.filter(p => p.stage === "serving"), empty: "No active consultations" },
    { title: "Seen", color: "bg-emerald-500", rows: patients.filter(p => p.stage === "done"), empty: "No completed visits yet" },
  ];
  const missed = patients.filter(p => p.stage === "no_show").length;
  const cancelled = patients.filter(p => p.stage === "cancelled").length;
  return <div className="p-2 sm:p-3">
    {checkIn.isError && <p role="alert" className="mb-2 text-sm text-destructive">{checkIn.error.message}</p>}
    <div className="@container">
      <div className="grid gap-3 @min-[580px]:grid-cols-2 @min-[1200px]:grid-cols-4">
        {groups.map(({title, color, rows, empty}) => (
          <section key={title} aria-label={title} className="min-w-0 rounded-2xl border border-border/70 bg-muted/55 p-2">
            <h4 className="flex items-center gap-2 px-1 pb-2 pt-1 text-[13px] font-semibold">
              <span className={color+" size-2 rounded-full ring-4 ring-background"} />{title}
              <span className="ml-auto rounded-full bg-card px-2 text-xs leading-5 tabular-nums">{rows.length}</span>
            </h4>
            <div className="max-h-[24rem] space-y-2 overflow-y-auto">
              {!rows.length && <p className="grid min-h-16 place-items-center rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground">{empty}</p>}
              {rows.map(p => {
                const expected = p.stage === "waiting" && p.status === "booked";
                const desk = p.stage === "serving" && openDoctor;
                const go = desk || openQueue;
                return <article key={p.id} className="rounded-xl bg-card p-3 shadow-xs ring-1 ring-inset ring-border/60">
                  <div className="flex items-center gap-2">
                    <Avatar name={p.patientName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold" title={p.patientName}>{p.patientName}</p>
                      <p className="truncate text-xs text-muted-foreground">{p.doctor.name}{p.doctor.roomNumber ? " · "+p.doctor.roomNumber : ""}</p>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-muted-foreground">#{p.tokenNo}</span>
                  </div>
                  {p.priority !== "normal" && <span className="mt-1 inline-block rounded-md bg-destructive/10 px-2 py-1 text-xs font-bold text-destructive">{p.priority === "emergency" ? "Emergency" : "High priority"}</span>}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      {p.stage === "done" ? <Check className="size-3.5 text-success"/> : <Clock3 className="size-3.5"/>}
                      {expected ? "Booked" : p.stage === "done" ? "Completed" : p.stage === "serving" ? "In room" : p.waitLabel || "Checked in"}
                    </span>
                    {expected && openQueue ? <button type="button" disabled={checkIn.isPending} onClick={()=>checkIn.mutate(p.id)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary/10 px-3 font-semibold text-primary hover:bg-primary/20 disabled:opacity-50">
                      <LogIn className="size-3.5"/>{checkIn.isPending && checkIn.variables === p.id ? "Checking in…" : "Check in"}
                    </button> : go && p.stage !== "done" ? <button type="button" onClick={()=>go(p.doctor.id)} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-primary px-3 font-semibold text-primary-foreground hover:bg-primary/90">
                      {desk ? <Stethoscope className="size-3.5"/> : <ArrowUpRight className="size-3.5"/>}{desk ? "Doctor desk" : "Open queue"}
                    </button> : null}
                  </div>
                </article>;
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
    {missed+cancelled>0 && <p className="mt-2 text-xs text-muted-foreground">{missed} no-show · {cancelled} cancelled · See list for details</p>}
  </div>;
}
