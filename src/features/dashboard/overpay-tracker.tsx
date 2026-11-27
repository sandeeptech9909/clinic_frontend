"use client";

import { Input } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { markOverpayCleared, overpaysQuery } from "@/api/queue/queue.api";
import { ApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;

/** Desk already Paid + Razorpay also paid — tick when refunded outside. Pro+. */
export function OverpayTracker({ date }: { date: string }) {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const allow = session.data?.clinic?.allowDeskUpi === true;
  const desk = session.data?.role === "owner" || session.data?.role === "receptionist";
  const overpays = useQuery({ ...overpaysQuery(date), enabled: allow && desk });
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const toggle = useMutation({
    mutationFn: (input: { id: string; done: boolean; note?: string | null }) =>
      markOverpayCleared(input.id, { done: input.done, note: input.note }),
    onSuccess: async (_data, vars) => {
      toast.success(vars.done ? "Overpay marked refunded outside." : "Overpay mark cleared.");
      setNoteFor(null);
      setNote("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["overpays", date] }),
        queryClient.invalidateQueries({ queryKey: ["day-close", date] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] }),
      ]);
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 403) return;
      toast.error(err instanceof ApiError ? err.message : "Could not update overpay");
    },
  });

  if (!allow || !desk) return null;

  if (overpays.isError) {
    if (overpays.error instanceof ApiError && overpays.error.status === 403) return null;
    return (
      <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
        {overpays.error instanceof ApiError ? overpays.error.message : "Could not load overpays."}
      </p>
    );
  }
  if (overpays.isPending || !overpays.data || overpays.data.items.length === 0) return null;

  const open = overpays.data.items.filter((row) => !row.overpayClearedAt);
  const done = overpays.data.items.filter((row) => row.overpayClearedAt);

  return (
    <div className="rounded-xl border border-rose-300/80 bg-rose-50/80 px-3 py-3 text-xs text-rose-950">
      <p className="font-semibold">Double-pay / overpay</p>
      <p className="mt-0.5 opacity-90">
        Online pay after desk already marked Paid — refund that amount in Razorpay / cash outside ClinicTurn
        {overpays.data.openTotal > 0 ? ` · still open ${rupees(overpays.data.openTotal)}` : " · all cleared"}
      </p>
      <ul className="mt-3 space-y-2">
        {open.map((row) => (
          <li key={row.id} className="rounded-lg border border-rose-200/80 bg-white/70 px-2.5 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">
                  #{row.tokenNo} · {row.patientName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {row.doctorName} · Extra online {rupees(row.amountInr)}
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
          <summary className="cursor-pointer font-semibold text-rose-900/80">Cleared ({done.length})</summary>
          <ul className="mt-2 space-y-1.5">
            {done.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span>
                  #{row.tokenNo} · {row.patientName} · {rupees(row.amountInr)}
                  {row.overpayClearedNote ? ` · ${row.overpayClearedNote}` : ""}
                </span>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ id: row.id, done: false })}
                >
                  Undo
                </Button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
