"use client";

import { activePlansQuery } from "@/api/care/care.api";
import { Page } from "@/components/shell/page";
import { EmptyNote, PanelHead, Segmented, StatCard } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { PlanCard } from "@/features/patients/components/patient-care";
import { getClinicToday } from "@/lib/dates";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck2, CalendarClock, ClipboardCheck, Wallet } from "lucide-react";
import { useState } from "react";

/** Open treatment plans: who comes for the next sitting, and how much is still to collect. */
export function PlansScreen() {
  const plans = useQuery(activePlansQuery);
  const queryClient = useQueryClient();
  const [view, setView] = useState<"week" | "all" | "due">("week");
  const today = getClinicToday();
  const weekEnd = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const rows = plans.data?.plans ?? [];
  const shown = rows.filter((row) =>
    view === "all" ? true : view === "due" ? row.balance > 0 : row.nextDate != null && row.nextDate >= today && row.nextDate <= weekEnd,
  );
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["treatment-plans"] });

  return (
    <Page>
      <h1 className="sr-only">Treatment plans</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={ClipboardCheck} label="Open plans" value={plans.data ? rows.length : undefined} loading={plans.isPending} hint="Sittings still to do" />
        <StatCard
          icon={CalendarClock}
          label="Sittings this week"
          value={plans.data ? rows.filter((row) => row.nextDate && row.nextDate >= today && row.nextDate <= weekEnd).length : undefined}
          loading={plans.isPending}
          hint="Patients get a WhatsApp reminder the day before"
        />
        <StatCard icon={Wallet} tone="warn" label="Balance to collect" value={plans.data ? `₹${plans.data.balance.toLocaleString("en-IN")}` : undefined} loading={plans.isPending} hint="Across open plans" />
      </div>
      <section className="rounded-2xl border border-border/60 bg-card shadow-card">
        <PanelHead
          icon={CalendarCheck2}
          title="Sittings and balance"
          hint="Start a plan from the patient's file → Specialty care"
          className="border-b border-border/60 p-4 sm:px-5"
          action={
            <Segmented
              label="Show"
              value={view}
              onChange={setView}
              options={[
                { value: "week", label: "This week" },
                { value: "due", label: "Balance due" },
                { value: "all", label: "All open", count: rows.length },
              ]}
            />
          }
        />
        <div className="p-4 sm:p-5">
          {plans.isPending ? (
            <Skeleton className="h-32 rounded-2xl" />
          ) : shown.length === 0 ? (
            <EmptyNote icon={CalendarCheck2} title={view === "week" ? "No sittings this week" : "Nothing here"} hint="Plans for root canals, braces, physiotherapy or a course of treatment show up here." />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {shown.map((plan) => (
                <PlanCard key={plan.id} plan={plan} today={today} onChanged={refresh} showPatient />
              ))}
            </div>
          )}
        </div>
      </section>
    </Page>
  );
}
