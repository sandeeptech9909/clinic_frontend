"use client";

import { Input } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { downloadCreditNotePdf, markRefundOutside, refundsQuery } from "@/api/queue/queue.api";
import { ApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { useState } from "react";

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;

/** Cancelled / no-show visits with money — tick when refunded outside ClinicTurn. */
export function RefundTracker({ date }: { date: string }) {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const allowCreditNotes = session.data?.clinic?.allowReports === true;
  const refunds = useQuery(refundsQuery(date));
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const toggle = useMutation({
    mutationFn: (input: { id: string; done: boolean; note?: string | null }) =>
      markRefundOutside(input.id, { done: input.done, note: input.note }),
    onSuccess: async (data, vars) => {
      toast.success(
        vars.done
          ? data.creditNoteNo
            ? `Refunded outside · credit note ${data.creditNoteNo}`
            : "Marked refunded outside ClinicTurn."
          : "Refund mark cleared.",
      );
      setNoteFor(null);
      setNote("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["refunds", date] }),
        queryClient.invalidateQueries({ queryKey: ["day-close", date] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] }),
      ]);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not update refund"),
  });

  if (refunds.isPending) {
    return (
      <div className="rounded-xl border border-border/80 bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
        Loading refunds…
      </div>
    );
  }

  if (refunds.isError) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
        {refunds.error instanceof ApiError ? refunds.error.message : "Could not load refund tracker."}
      </div>
    );
  }

  if (!refunds.data || refunds.data.items.length === 0) return null;

  const open = refunds.data.items.filter((row) => !row.refundOutsideAt);
  const done = refunds.data.items.filter((row) => row.refundOutsideAt);

  return (
    <div className="rounded-xl border border-amber-300/80 bg-amber-50/80 px-3 py-3 text-xs text-amber-950">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">Refund tracker</p>
          <p className="mt-0.5 opacity-90">
            Cancelled / no-show with money
            {refunds.data.openOnline > 0 || refunds.data.openDesk > 0
              ? ` · still open Online ${rupees(refunds.data.openOnline)} / Desk ${rupees(refunds.data.openDesk)}`
              : " · all marked done"}
          </p>
        </div>
      </div>

      <ul className="mt-3 space-y-2">
        {open.map((row) => (
          <li key={row.id} className="rounded-lg border border-amber-200/80 bg-white/70 px-2.5 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">
                  #{row.tokenNo} · {row.patientName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {row.doctorName} · {row.status === "no_show" ? "Missed" : "Cancelled"} ·{" "}
                  {row.onlineInr > 0 ? `Online ${rupees(row.onlineInr)}` : ""}
                  {row.onlineInr > 0 && row.deskInr > 0 ? " + " : ""}
                  {row.deskInr > 0 ? `Desk ${rupees(row.deskInr)}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ id: row.id, done: true, note: null })}
                >
                  Refunded outside
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  disabled={toggle.isPending}
                  onClick={() => {
                    setNoteFor(noteFor === row.id ? null : row.id);
                    setNote("");
                  }}
                >
                  {noteFor === row.id ? "Cancel note" : "Add note"}
                </Button>
              </div>
            </div>
            {noteFor === row.id ? (
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <label className="min-w-[12rem] flex-1 text-[11px]">
                  Note
                  <Input
                    className="mt-1"
                    value={note}
                    maxLength={200}
                    placeholder="e.g. Razorpay refund #… / cash returned"
                    onChange={(event) => setNote(event.target.value.slice(0, 200))}
                  />
                </label>
                <Button
                  type="button"
                  size="xs"
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ id: row.id, done: true, note: note.trim() || null })}
                >
                  Save with note
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      {done.length > 0 ? (
        <details className="mt-3">
          <summary className="cursor-pointer font-semibold text-amber-900/80">
            Already marked ({done.length})
          </summary>
          <ul className="mt-2 space-y-1.5">
            {done.map((row) => (
              <li key={row.id} className={cn("flex flex-wrap items-center justify-between gap-2 text-[11px]")}>
                <span>
                  #{row.tokenNo} · {row.patientName} · {rupees(row.amountInr)}
                  {row.refundOutsideNote ? ` · ${row.refundOutsideNote}` : ""}
                </span>
                <div className="flex flex-wrap gap-1">
                  {allowCreditNotes ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      className="gap-1"
                      onClick={() => {
                        void downloadCreditNotePdf(row.id).catch((err) =>
                          toast.error(err instanceof ApiError ? err.message : "Could not open credit note"),
                        );
                      }}
                    >
                      <FileText className="size-3" />
                      Credit note
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={toggle.isPending}
                    onClick={() => toggle.mutate({ id: row.id, done: false })}
                  >
                    Undo
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
