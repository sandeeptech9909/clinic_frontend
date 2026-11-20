"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { dueAgingQuery, remindPayment } from "@/api/queue/queue.api";
import { Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { toastPayReminderResult } from "@/lib/pay-reminder-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;

/** Pro+: unpaid visits by age, with one-tap pay reminder. */
export function DueAgingPanel() {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const allow = session.data?.clinic?.allowReports === true;
  const due = useQuery(dueAgingQuery(allow && (session.data?.role === "owner" || session.data?.role === "receptionist")));

  const remind = useMutation({
    mutationFn: (id: string) => remindPayment(id),
    onSuccess: async (result) => {
      toastPayReminderResult(result);
      await queryClient.invalidateQueries({ queryKey: ["due-aging"] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not send reminder"),
  });

  if (!allow) return null;
  if (due.isPending) return null;
  if (due.isError) {
    if (due.error instanceof ApiError && due.error.status === 403) return null;
    return (
      <Panel className="text-sm text-destructive">
        {due.error instanceof ApiError ? due.error.message : "Could not load Due aging."}
      </Panel>
    );
  }
  if (!due.data || due.data.count === 0) return null;

  const { buckets, items, amountInr, count } = due.data;

  return (
    <Panel className="flex flex-col gap-3" aria-label="Due aging">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Due aging</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {count} unpaid visit{count === 1 ? "" : "s"} · {rupees(amountInr)} still due (last 90 days)
        </p>
      </div>
      <div className="flex flex-wrap gap-2 text-[11px]">
        <Bucket label="Today" value={buckets.d0} />
        <Bucket label="1–7d" value={buckets.d1to7} />
        <Bucket label="8–30d" value={buckets.d8to30} />
        <Bucket label="31d+" value={buckets.d31plus} />
      </div>
      <ul className="space-y-2">
        {items.slice(0, 12).map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2 text-xs">
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">
                #{row.tokenNo} · {row.patientName}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {row.doctorName} · {row.visitDate}
                {row.daysPastDue > 0 ? ` · ${row.daysPastDue}d overdue` : " · today"} · {rupees(row.dueInr)}
              </p>
            </div>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={remind.isPending || row.reminderSent || !row.canRemind}
              title={!row.canRemind ? "No WhatsApp number on this visit" : undefined}
              onClick={() => remind.mutate(row.id)}
            >
              {row.reminderSent ? "Reminded" : !row.canRemind ? "No WhatsApp" : "Pay reminder"}
            </Button>
          </li>
        ))}
      </ul>
      {items.length > 12 ? (
        <p className="text-[11px] text-muted-foreground">Showing 12 of {items.length}. Clear older dues from the queue.</p>
      ) : null}
    </Panel>
  );
}

function Bucket({ label, value }: { label: string; value: number }) {
  return (
    <span className="rounded-lg border border-border/80 bg-muted/30 px-2.5 py-1 tabular-nums">
      <span className="text-muted-foreground">{label}</span>{" "}
      <b className="text-foreground">{value}</b>
    </span>
  );
}
