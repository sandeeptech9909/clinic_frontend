"use client";

import { RECALL_PERIODS, recallQuery } from "@/api/care/insights.api";
import { Page } from "@/components/shell/page";
import { FilterBar, PeriodPicker } from "@/components/ui/filters";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardTitle, Panel } from "@/features/dashboard/clinic-overview";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/lib/use-is-mobile";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { HeartPulse, IndianRupee, Phone, Pill, Send, UserCheck } from "lucide-react";
import Link from "next/link";
import { useState, type ComponentType } from "react";

const rupees = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

const KIND_LABEL: Record<string, string> = {
  followup: "Follow-up due",
  followup2: "Follow-up, second reminder",
  noshow: "Missed visit",
  refill: "Medicines running out",
  chronic: "Regular check-up",
  care: "Vaccine, scan or sitting",
  ask_back: "Asked back from Lost revenue",
};

function Stat({ label, value, note, icon: Icon, tint }: { label: string; value: string; note: string; icon: ComponentType<{ className?: string }>; tint: string }) {
  return (
    <div className="min-w-0 px-4 py-3.5">
      <div className="flex items-center gap-2">
        <span className={cn("grid size-6 shrink-0 place-items-center rounded-md", tint)}>
          <Icon className="size-3.5" />
        </span>
        <p className="truncate text-[12px] text-muted-foreground">{label}</p>
      </div>
      <p className="mt-1.5 truncate text-[21px] leading-tight font-semibold tracking-[-0.02em] tabular-nums">{value}</p>
      <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">{note}</p>
    </div>
  );
}

/**
 * The recall engine: every message that asked a patient back, who came back within three weeks and
 * what those visits brought in, how patients answer their medicine reminders, and who is most
 * likely to drop off, so the desk can call them first.
 */
export function RecallScreen() {
  const [days, setDays] = useState<(typeof RECALL_PERIODS)[number]>(30);
  const report = useQuery({ ...recallQuery(days), placeholderData: keepPreviousData });
  const data = report.data;
  const most = Math.max(1, ...(data?.kinds ?? []).map((row) => row.sent));
  const mobile = useIsMobile();
  // Nothing went out: one plain note in place of two empty reports.
  const quiet = data ? data.sent === 0 && data.recovered.length === 0 : false;

  return (
    <Page>
      <h1 className="sr-only">Recall</h1>
      <FilterBar>
        {data ? (
          <PeriodPicker
            value={String(days)}
            onChange={(value) => setDays(Number(value) as (typeof RECALL_PERIODS)[number])}
            from={data.from}
            to={data.to}
            presets={RECALL_PERIODS.map((value) => ({ value: String(value), label: `Last ${value} days` }))}
          />
        ) : (
          <Skeleton className="h-9 w-56 rounded-xl" />
        )}
      </FilterBar>

      <Card className="grid shrink-0 grid-cols-2 gap-px overflow-hidden bg-border/60 p-0 sm:p-0 lg:grid-cols-4 [&>*]:bg-card">
        <Stat label="Asked back" value={data ? String(data.sent) : "—"} note="Reminders sent" icon={Send} tint="bg-primary/10 text-primary" />
        <Stat label="Came back" value={data ? String(data.cameBack) : "—"} note={data?.sent ? `${percent(data.cameBack, data.sent)}% within 3 weeks` : "Within 3 weeks of a reminder"} icon={UserCheck} tint="bg-success/10 text-success" />
        <Stat label="Brought in" value={data ? rupees(data.value) : "—"} note="Fees of those visits" icon={IndianRupee} tint="bg-chart-3/12 text-chart-3" />
        <Stat
          label="Medicines taken"
          value={data ? (data.adherence.answered ? `${percent(data.adherence.taken, data.adherence.answered)}%` : "—") : "—"}
          note={data?.adherence.answered ? `${data.adherence.taken} of ${data.adherence.answered} answered doses` : "No answers yet"}
          icon={Pill}
          tint="bg-chart-4/15 text-chart-4"
        />
      </Card>

      <div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-2">
        {quiet ? (
          <Panel>
            <CardTitle title="No reminders in this period" hint={`Last ${days} days`} />
            <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
              ClinicTurn asks patients back on WhatsApp when a follow-up is due, a visit was missed, medicines are running
              out or a check-up is due. Once those go out, this page shows who came back and what it brought in.
            </p>
            <Link href="/app/lost-revenue" className="mt-4 inline-flex h-9 w-fit items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold text-primary ring-1 ring-primary/30 hover:bg-primary/8">
              <Send className="size-3.5" />
              See who to ask back
            </Link>
          </Panel>
        ) : (
        <Panel>
          <CardTitle title="What brought them back" hint="By the reason for the reminder" />
          <ul className="mt-3 space-y-3">
            {!data ? <Skeleton className="h-28 rounded-xl" /> : null}
            {data && data.kinds.length === 0 ? <li className="py-6 text-center text-[12.5px] text-muted-foreground">No reminders went out in this period.</li> : null}
            {(data?.kinds ?? []).map((row) => (
              <li key={row.kind}>
                <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                  <span className="font-medium text-foreground/85">{KIND_LABEL[row.kind] ?? row.kind}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {row.cameBack}/{row.sent} came · <span className="font-semibold text-foreground">{rupees(row.value)}</span>
                  </span>
                </div>
                <span className="relative mt-1.5 block h-2 rounded-full bg-muted">
                  <span className="absolute inset-y-0 left-0 rounded-full bg-primary/25" style={{ width: `${(row.sent / most) * 100}%` }} />
                  <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${(row.cameBack / most) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        )}

        <Panel className="p-0 sm:p-0">
          <div className="px-4 pt-4 sm:px-5 sm:pt-5">
            <CardTitle title="Call these first" hint="Most likely to stop coming" />
          </div>
          <ul className="mt-2 flex-1 divide-y divide-border/60 overflow-y-auto">
            {!data ? <Skeleton className="m-4 h-28 rounded-xl" /> : null}
            {data && data.atRisk.length === 0 ? (
              <li className="flex flex-col items-center px-4 py-8 text-center">
                <HeartPulse className="size-5 text-success" />
                <p className="mt-2 text-[12.5px] text-muted-foreground">Nobody looks at risk right now.</p>
              </li>
            ) : null}
            {(data?.atRisk ?? []).map((row) => (
              <li key={row.patientId} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                <Link href={`/app/patients?patient=${row.patientId}`} className="min-w-0 flex-1 rounded-lg hover:text-primary">
                  <span className="block truncate text-[14px] font-semibold">{row.name}</span>
                  <span className="block text-[12px] text-warning sm:truncate">{row.reasons.join(" · ")}</span>
                </Link>
                <a href={`tel:${row.phone}`} aria-label={`Call ${row.name}`} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium ring-1 ring-border hover:bg-muted">
                  <Phone className="size-3.5" />
                  Call
                </a>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {quiet ? null : (
      <Panel className="p-0 sm:p-0">
        <div className="px-4 pt-4 sm:px-5 sm:pt-5">
          <CardTitle title="Came back" hint="The visit that followed each reminder" />
        </div>
        {mobile ? (
          <ul className="mt-3 divide-y divide-border/50 border-t border-border/60">
            {data && data.recovered.length === 0 ? (
              <li className="px-4 py-8 text-center text-[13px] text-muted-foreground">Nobody has come back from a reminder in this period yet.</li>
            ) : null}
            {(data?.recovered ?? []).map((row) => (
              <li key={row.visitId} className="flex items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold">{row.name}</p>
                  <p className="text-[12px] text-muted-foreground">{KIND_LABEL[row.kind] ?? row.kind}</p>
                  <p className="text-[12px] text-muted-foreground tabular-nums">
                    Asked {shortDate(row.sentAt)} · came {shortDate(row.visitDate)}
                  </p>
                </div>
                <span className="shrink-0 text-[14px] font-semibold tabular-nums">{row.fee ? rupees(row.fee) : "—"}</span>
              </li>
            ))}
          </ul>
        ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-[12.5px]">
            <thead>
              <tr className="border-y border-border/60 text-left text-[11px] text-muted-foreground">
                <th className="px-5 py-2 font-medium">Patient</th>
                <th className="px-3 py-2 font-medium">Reminder</th>
                <th className="px-3 py-2 font-medium">Sent</th>
                <th className="px-3 py-2 font-medium">Visit</th>
                <th className="px-5 py-2 text-right font-medium">Fee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {data && data.recovered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-muted-foreground">
                    Nobody has come back from a reminder in this period yet.
                  </td>
                </tr>
              ) : null}
              {(data?.recovered ?? []).map((row) => (
                <tr key={row.visitId}>
                  <td className="px-5 py-2.5 font-medium">{row.name}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{KIND_LABEL[row.kind] ?? row.kind}</td>
                  <td className="px-3 py-2.5 tabular-nums text-muted-foreground">{shortDate(row.sentAt)}</td>
                  <td className="px-3 py-2.5 tabular-nums">{shortDate(row.visitDate)}</td>
                  <td className="px-5 py-2.5 text-right font-semibold tabular-nums">{row.fee ? rupees(row.fee) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </Panel>
      )}
    </Page>
  );
}
