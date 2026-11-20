"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { patientDuesQuery, remindPayment } from "@/api/queue/queue.api";
import { Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { toastPayReminderResult } from "@/lib/pay-reminder-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;

/** Pro+: patients with open dues across visits (running balance). */
export function PatientDuesPanel() {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const allow = session.data?.clinic?.allowReports === true;
  const desk = session.data?.role === "owner" || session.data?.role === "receptionist";
  const dues = useQuery(patientDuesQuery(allow && desk));

  const remind = useMutation({
    mutationFn: (id: string) => remindPayment(id),
    onSuccess: async (result) => {
      toastPayReminderResult(result);
      await queryClient.invalidateQueries({ queryKey: ["patient-dues"] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not send reminder"),
  });

  if (!allow || !desk) return null;
  if (dues.isPending) return null;
  if (dues.isError) {
    if (dues.error instanceof ApiError && dues.error.status === 403) return null;
    return (
      <Panel className="text-sm text-destructive">
        {dues.error instanceof ApiError ? dues.error.message : "Could not load patient dues."}
      </Panel>
    );
  }
  if (!dues.data || dues.data.count === 0) return null;

  return (
    <Panel className="flex flex-col gap-3" aria-label="Patient dues">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Patient dues</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {dues.data.count} patient{dues.data.count === 1 ? "" : "s"} · {rupees(dues.data.amountInr)} open (last 365 days)
        </p>
      </div>
      <ul className="space-y-2">
        {dues.data.patients.slice(0, 10).map((row) => (
          <li key={row.patientId} className="rounded-xl border border-border/80 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{row.patientName}</p>
                <p className="text-[11px] text-muted-foreground">
                  {row.openVisits} visit{row.openVisits === 1 ? "" : "s"} · oldest {row.oldestVisitDate} ·{" "}
                  {rupees(row.dueInr)}
                </p>
              </div>
              <Button render={<Link href={`/app/patients?patient=${row.patientId}`} />} nativeButton={false} size="xs" variant="outline">
                Open
              </Button>
            </div>
            <ul className="mt-2 space-y-1 border-t border-border/60 pt-2">
              {row.items.slice(0, 4).map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span>
                    #{item.tokenNo} · {item.visitDate} · {item.doctorName} · {rupees(item.dueInr)}
                  </span>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={remind.isPending || item.reminderSent || !item.canRemind}
                    title={!item.canRemind ? "No WhatsApp number on this visit" : undefined}
                    onClick={() => remind.mutate(item.id)}
                  >
                    {item.reminderSent ? "Reminded" : !item.canRemind ? "No WhatsApp" : "Remind"}
                  </Button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
