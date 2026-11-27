"use client";

import { Input, inputClass, labelClass } from "@/components/ui/field";
import {
  addDayExpense,
  closeDay,
  dayCloseQuery,
  downloadSettlementPdf,
  removeDayExpense,
} from "@/api/queue/queue.api";
import { sessionQuery } from "@/api/auth/auth.api";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/shell/page";
import { toast } from "@/components/ui/toaster";
import { ApiError } from "@/api/client";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, CheckCircle2, FileDown, Globe, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { OverpayTracker } from "./overpay-tracker";
import { RefundTracker } from "./refund-tracker";

const rupees = (amount: number) => `₹${Math.round(amount).toLocaleString("en-IN")}`;

/** Evening cash tally: Desk vs Online vs Due, with optional cash count + note. */
export function DayClosePanel({ date }: { date: string }) {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const allowExpenses = session.data?.clinic?.allowReports === true;
  const summary = useQuery(dayCloseQuery(date));
  const [note, setNote] = useState("");
  const [cashCounted, setCashCounted] = useState("");
  const [expenseLabel, setExpenseLabel] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseMode, setExpenseMode] = useState<"cash" | "upi" | "other">("cash");

  // Fill the form from a saved close; a new day (or one not closed yet) starts empty instead of
  // keeping the last day's note and cash count. Typing never re-runs this.
  const closed = summary.data?.closed;
  const closedAt = closed?.closedAt;
  useEffect(() => {
    setNote(closed?.note ?? "");
    setCashCounted(closed?.cashCountedInr != null ? String(closed.cashCountedInr) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, closedAt]);

  const data = summary.data;
  const cashTarget = data?.netExpectedCash ?? data?.expectedCash ?? 0;

  const save = useMutation({
    mutationFn: () =>
      closeDay({
        date,
        note: note.trim() || null,
        cashCountedInr: cashCounted.trim() ? Number(cashCounted) : null,
      }),
    onSuccess: async (next) => {
      const target = next.netExpectedCash ?? next.expectedCash;
      toast.success(
        next.closed
          ? `Day closed · cash expected ${rupees(target)}${
              next.closed.cashCountedInr != null ? ` · counted ${rupees(next.closed.cashCountedInr)}` : ""
            }`
          : "Day close saved.",
      );
      await queryClient.invalidateQueries({ queryKey: ["day-close", date] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not close the day"),
  });

  const addExpense = useMutation({
    mutationFn: () =>
      addDayExpense({
        date,
        label: expenseLabel.trim(),
        amountInr: Number(expenseAmount),
        mode: expenseMode,
      }),
    onSuccess: async () => {
      toast.success("Expense added.");
      setExpenseLabel("");
      setExpenseAmount("");
      setExpenseMode("cash");
      await queryClient.invalidateQueries({ queryKey: ["day-close", date] });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 403) {
        toast.error("Day expenses need Pro or Enterprise.");
        return;
      }
      toast.error(err instanceof ApiError ? err.message : "Could not add expense");
    },
  });

  const dropExpense = useMutation({
    mutationFn: (expenseId: string) => removeDayExpense({ date, expenseId }),
    onSuccess: async () => {
      toast.success("Expense removed.");
      await queryClient.invalidateQueries({ queryKey: ["day-close", date] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not remove expense"),
  });

  if (summary.isPending) {
    return (
      <Panel className="flex flex-col gap-2" aria-label="Day close">
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Day close</p>
        <p className="text-sm text-muted-foreground">Loading today’s tally…</p>
      </Panel>
    );
  }

  if (summary.isError || !data) {
    return (
      <Panel className="flex flex-col gap-2" aria-label="Day close">
        <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Day close</p>
        <p className="text-sm text-destructive">
          {summary.error instanceof ApiError ? summary.error.message : "Could not load today’s money tally."}
        </p>
      </Panel>
    );
  }

  const mismatch =
    data.closed?.cashCountedInr != null && Math.round(data.closed.cashCountedInr) !== Math.round(cashTarget);
  const liveMismatch =
    cashCounted.trim() !== "" &&
    Number.isFinite(Number(cashCounted)) &&
    Math.round(Number(cashCounted)) !== Math.round(cashTarget);
  const dayLabel = (() => {
    try {
      return new Date(`${date}T12:00:00`).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    } catch {
      return date;
    }
  })();

  return (
    <Panel className="flex flex-col gap-4" aria-label="Day close">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Day close</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Evening tally for {dayLabel} · Desk cash vs online already settled
          </p>
        </div>
        {data.closed ? (
          <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="size-3.5" />
            Closed {new Date(data.closed.closedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile
          icon={Banknote}
          label="Cash at desk"
          value={rupees(cashTarget)}
          hint={
            data.expensesTotalInr > 0 && cashTarget !== data.expectedCash
              ? `After cash expenses · gross ${rupees(data.expectedCash)}`
              : "Count this in the drawer"
          }
        />
        <Tile icon={Wallet} label="Desk total" value={rupees(data.deskTotal)} hint="Cash + UPI + card" />
        <Tile icon={Globe} label="Online" value={rupees(data.onlineTotal)} hint="Already in Razorpay" />
        <Tile
          icon={Wallet}
          label="Still due"
          value={rupees(data.pending.amount)}
          hint={`${data.pending.count} visit${data.pending.count === 1 ? "" : "s"}`}
          warn={data.pending.amount > 0}
        />
      </div>

      <RefundTracker date={date} />
      <OverpayTracker date={date} />

      {(data.refundOnlineOpen > 0 || data.refundDeskOpen > 0) && (
        <p className="text-xs font-semibold text-amber-800">
          Open refunds still · Online {rupees(data.refundOnlineOpen)} · Desk {rupees(data.refundDeskOpen)}. Mark them
          above before you leave.
        </p>
      )}
      {data.overpayOpen > 0 ? (
        <p className="text-xs font-semibold text-rose-800">
          Double-pay still open {rupees(data.overpayOpen)} — refund outside Razorpay / cash, then mark above.
        </p>
      ) : null}
      {allowExpenses && data.expensesTotalInr > 0 && !data.closed ? (
        <p className="text-[11px] text-muted-foreground">
          Petty cash logged {rupees(data.expensesTotalInr)} · drawer expected is after cash spends.
        </p>
      ) : null}

      {allowExpenses ? (
        <div className="rounded-xl border border-border/80 bg-muted/15 px-3 py-3 text-xs">
          <p className="font-semibold text-foreground">Petty cash / day expenses</p>
          <p className="mt-0.5 text-muted-foreground">
            Cash spends reduce drawer expected. UPI / other are logged only.
            {data.expensesTotalInr > 0 ? ` · today ${rupees(data.expensesTotalInr)}` : ""}
          </p>
          {data.expenses.length > 0 ? (
            <ul className="mt-2 space-y-1.5">
              {data.expenses.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {row.label} · {rupees(row.amountInr)} · {row.mode}
                    {row.note ? ` · ${row.note}` : ""}
                  </span>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    disabled={dropExpense.isPending || Boolean(data.closed)}
                    onClick={() => dropExpense.mutate(row.id)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-muted-foreground">No expenses logged yet.</p>
          )}
          {!data.closed ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_100px_100px_auto]">
              <label className={cn(labelClass, "text-[11px]")}>
                What for
                <Input
                  
                  value={expenseLabel}
                  maxLength={80}
                  placeholder="e.g. Tea / courier / cleaning"
                  onChange={(event) => setExpenseLabel(event.target.value.slice(0, 80))}
                />
              </label>
              <label className={cn(labelClass, "text-[11px]")}>
                Amount (₹)
                <Input
                  
                  inputMode="numeric"
                  value={expenseAmount}
                  placeholder="0"
                  onChange={(event) => setExpenseAmount(event.target.value.replace(/\D/g, "").slice(0, 8))}
                />
              </label>
              <label className={cn(labelClass, "text-[11px]")}>
                Mode
                <select
                  className={cn(inputClass)}
                  value={expenseMode}
                  onChange={(event) => setExpenseMode(event.target.value as "cash" | "upi" | "other")}
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <div className="flex items-end">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={addExpense.isPending}
                  disabled={expenseLabel.trim().length < 2 || !expenseAmount || Number(expenseAmount) <= 0}
                  onClick={() => addExpense.mutate()}
                >
                  Add
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-[140px_1fr_auto]">
        <label className={cn(labelClass, "text-xs")}>
          Cash counted (₹)
          <Input
            
            inputMode="numeric"
            value={cashCounted}
            placeholder={String(Math.round(cashTarget))}
            onChange={(event) => setCashCounted(event.target.value.replace(/\D/g, "").slice(0, 8))}
          />
        </label>
        <label className={cn(labelClass, "text-xs sm:col-span-1")}>
          Handover note
          <Input
            
            value={note}
            maxLength={500}
            placeholder="e.g. Cash handed to owner · UPI matches Razorpay"
            onChange={(event) => setNote(event.target.value.slice(0, 500))}
          />
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5"
            onClick={() => {
              void downloadSettlementPdf(date).catch((err) =>
                toast.error(err instanceof ApiError ? err.message : "Could not open settlement PDF"),
              );
            }}
          >
            <FileDown className="size-3.5" />
            Doctor slip
          </Button>
          <Button type="button" size="sm" loading={save.isPending} onClick={() => save.mutate()}>
            {data.closed ? "Update close" : "Close day"}
          </Button>
        </div>
      </div>

      {(mismatch || liveMismatch) && (
        <p className="text-xs font-semibold text-amber-800">
          Cash counted does not match expected cash ({rupees(cashTarget)}). Note the reason above before you leave.
        </p>
      )}
    </Panel>
  );
}

function Tile({
  icon: Icon,
  label,
  value,
  hint,
  warn,
}: {
  icon: typeof Banknote;
  label: string;
  value: string;
  hint: string;
  warn?: boolean;
}) {
  return (
    <div className={cn("rounded-xl border px-3 py-2.5", warn ? "border-warning/30 bg-warning/10" : "border-border/80 bg-muted/20")}>
      <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
        <Icon className="size-3.5" />
        {label}
      </p>
      <p className="mt-0.5 text-sm font-bold tabular-nums">{value}</p>
      <p className="text-[10px] text-muted-foreground">{hint}</p>
    </div>
  );
}
