"use client";

import { EmptyNote, PanelHead, StatCard } from "@/components/ui/panel-kit";
import { sessionQuery } from "@/api/auth/auth.api";
import { clinicReferralsQuery } from "@/api/queue/queue.api";
import { Page } from "@/components/shell/page";
import { Skeleton } from "@/components/ui/skeleton";
import { useClinicToday } from "@/lib/clinic-clock";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Stethoscope,
  Users,
  Wallet,
} from "lucide-react";
import { useState } from "react";

function shiftMonth(month: string, by: number) {
  const [year, value] = month.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(year, value - 1 + by, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** External doctors who send patients to this clinic — patients and fees per month. */
export function ReferralsScreen() {
  const session = useQuery(sessionQuery);
  const today = useClinicToday(
    session.data?.clinic?.timezone || "Asia/Kolkata",
  );
  const [month, setMonth] = useState(today.slice(0, 7));
  const data = useQuery(clinicReferralsQuery(month));
  const current = today.slice(0, 7);
  const sym = session.data?.clinic?.currencySymbol || "₹";

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-border/70 bg-card p-1 shadow-2xs">
          <button
            type="button"
            aria-label="Previous month"
            className="grid size-8 place-items-center rounded-lg hover:bg-muted"
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-32 px-1 text-center text-sm font-bold">
            {monthLabel(month)}
          </span>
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
        <p className="max-w-md text-xs text-muted-foreground">
          Patients name the referring doctor when they book, or reception adds
          it on the visit card.
        </p>
      </div>

      {data.isPending ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : !data.data || data.data.doctors.length === 0 ? (
        <section className="rounded-2xl border border-border/60 bg-card shadow-card">
          <EmptyNote
            icon={Stethoscope}
            title={`No referrals in ${monthLabel(month)}`}
            hint="When a booking names the doctor who sent the patient, that doctor shows here with patients and fees."
          />
        </section>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              icon={Stethoscope}
              label="Doctors"
              value={String(data.data.doctors.length)}
              hint="Sent at least one patient"
            />
            <StatCard
              icon={Users}
              label="Referred patients"
              value={String(data.data.patients)}
              hint={monthLabel(month)}
            />
            <StatCard
              icon={Wallet}
              tone="good"
              label="Business"
              value={`${sym}${data.data.business.toLocaleString("en-IN")}`}
              hint="Fees from referred visits"
            />
          </div>
          <section className="rounded-2xl border border-border/60 bg-card shadow-card">
            <PanelHead
              icon={Stethoscope}
              title="Referring doctors"
              hint="Most patients first"
              className="border-b border-border/60 p-4 sm:px-5"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/60 bg-muted/30 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-3 sm:px-5 font-semibold">Doctor</th>
                    <th className="px-3 py-3 text-right font-semibold">
                      Patients
                    </th>
                    <th className="px-3 py-3 text-right font-semibold">
                      Business
                    </th>
                    <th className="px-3 py-3 text-right font-semibold">Paid</th>
                    <th className="px-3 py-3 font-semibold">Last patient</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {data.data.doctors.map((doctor) => (
                    <tr key={`${doctor.name}-${doctor.phone ?? ""}`}>
                      <td className="px-4 py-3 sm:px-5">
                        <p className="font-medium">{doctor.name}</p>
                        {doctor.phone ? (
                          <p className="text-[11px] text-muted-foreground">
                            {doctor.phone}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {doctor.patients}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {sym}
                        {doctor.business.toLocaleString("en-IN")}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {sym}
                        {doctor.paid.toLocaleString("en-IN")}
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">
                        {new Date(
                          `${doctor.lastVisit}T00:00:00Z`,
                        ).toLocaleDateString("en-IN", {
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
          </section>
        </>
      )}
    </Page>
  );
}
