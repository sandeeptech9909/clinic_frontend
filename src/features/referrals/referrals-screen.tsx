"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { clinicReferralsQuery } from "@/api/queue/queue.api";
import { Page } from "@/components/shell/page";
import { Skeleton } from "@/components/ui/skeleton";
import { useClinicToday } from "@/lib/clinic-clock";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Stethoscope } from "lucide-react";
import { useState } from "react";

function shiftMonth(month: string, by: number) {
  const [year, value] = month.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(year, value - 1 + by, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

/** External doctors who send patients to this clinic — patients and fees per month. */
export function ReferralsScreen() {
  const session = useQuery(sessionQuery);
  const today = useClinicToday(session.data?.clinic?.timezone || "Asia/Kolkata");
  const [month, setMonth] = useState(today.slice(0, 7));
  const data = useQuery(clinicReferralsQuery(month));
  const current = today.slice(0, 7);
  const sym = session.data?.clinic?.currencySymbol || "₹";

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
          <button
            type="button"
            aria-label="Previous month"
            className="grid size-8 place-items-center rounded-lg hover:bg-muted"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-32 px-1 text-center text-sm font-bold">{monthLabel(month)}</span>
          <button
            type="button"
            aria-label="Next month"
            disabled={month >= current}
            className="grid size-8 place-items-center rounded-lg hover:bg-muted disabled:opacity-40"
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Patients name the referring doctor when they book, or reception adds it on the visit card.
        </p>
      </div>

      {data.isPending ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : !data.data || data.data.doctors.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <Stethoscope className="size-8 text-primary" />
          <p className="mt-3 text-sm font-semibold">No referrals in {monthLabel(month)}</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            When a booking names the doctor who sent the patient, that doctor shows here with patients and fees.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Kpi label="Doctors" value={String(data.data.doctors.length)} />
            <Kpi label="Referred patients" value={String(data.data.patients)} />
            <Kpi label="Business" value={`${sym}${data.data.business.toLocaleString("en-IN")}`} />
          </div>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2.5 font-semibold">Doctor</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Patients</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Business</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Paid</th>
                  <th className="px-3 py-2.5 font-semibold">Last patient</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.data.doctors.map((doctor) => (
                  <tr key={`${doctor.name}-${doctor.phone ?? ""}`}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium">{doctor.name}</p>
                      {doctor.phone ? <p className="text-[11px] text-muted-foreground">{doctor.phone}</p> : null}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{doctor.patients}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {sym}
                      {doctor.business.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {sym}
                      {doctor.paid.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {new Date(`${doctor.lastVisit}T00:00:00Z`).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        timeZone: "UTC",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Page>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card px-3.5 py-3">
      <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
    </div>
  );
}
