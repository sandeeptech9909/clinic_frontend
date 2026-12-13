"use client";

import { Input, inputClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { PaymentMode, PaymentStatus, QueueCard } from "@/api/queue/queue.api";
import {
  downloadInvoicePdf,
  remindPayment,
  sendReceipt,
  setBillingLines,
  updateAppointmentPayment,
} from "@/api/queue/queue.api";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  FileText,
  MessageCircle,
  Plus,
  QrCode,
  Lock,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { ApiError } from "@/api/client";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { allowedDeskModes } from "@/lib/desk-payment";
import { UpiQrCode } from "@/components/queue/upi-qr-code";
import { buildUpiPayUrl } from "@/lib/upi-pay";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { toast } from "@/components/ui/toaster";
import { toastPayReminderResult } from "@/lib/pay-reminder-toast";
import { toastReceiptResult } from "@/lib/receipt-toast";

type PaymentModalProps = {
  card: QueueCard | null;
  onClose: () => void;
  currencySymbol?: string;
  country?: "IN";
  plan?: "solo" | "starter" | "pro" | "enterprise";
  allowDeskUpi?: boolean;
  allowDeskCard?: boolean;
  clinicId?: string;
  clinicName?: string;
  deskUpiVpa?: string | null;
  /** When set, receipt button is labelled as GST invoice. */
  gstin?: string | null;
  /** Pro+: consultation + procedure / add-on lines. */
  allowItemized?: boolean;
};

type DraftLine = { kind: "consultation" | "procedure" | "addon" | "other"; description: string; amount: string };

export function PaymentModal({
  card,
  onClose,
  currencySymbol = "₹",
  country = "IN",
  plan,
  allowDeskUpi = false,
  allowDeskCard: _allowDeskCard = false,
  clinicId: _clinicId = "",
  clinicName = "Clinic",
  deskUpiVpa = null,
  gstin = null,
  allowItemized = false,
}: PaymentModalProps) {
  const queryClient = useQueryClient();
  // Never invent ₹500 — empty forces the desk to type the real fee when the card has none.
  const billFee = card?.consultationFee ?? null;
  const advancePaid = card?.advancePaidInr ?? 0;
  const remainingDue =
    billFee != null && billFee > 0
      ? Math.max(0, Math.round((billFee - advancePaid) * 100) / 100)
      : null;
  const [fee, setFee] = useState<string>(
    remainingDue != null && remainingDue > 0
      ? String(remainingDue)
      : billFee != null
        ? String(billFee)
        : "",
  );
  const [lines, setLines] = useState<DraftLine[]>(() => {
    if (card?.billingLines?.length) {
      return card.billingLines.map((row) => ({
        kind: row.kind,
        description: row.description,
        amount: String(row.amountInr),
      }));
    }
    return [{ kind: "consultation", description: "Consultation fee", amount: billFee != null ? String(billFee) : "" }];
  });
  const [itemized, setItemized] = useState(
    Boolean(allowItemized && ((card?.billingLines?.length ?? 0) > 1 || (card?.billingLines?.some((row) => row.kind !== "consultation") ?? false))),
  );
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(card?.paymentStatus || "paid");
  const allowedModes = allowedDeskModes({ country, plan, allowDeskUpi, allowDeskCard: false }).filter(
    (mode): mode is "cash" | "upi" => mode === "cash" || mode === "upi",
  );
  const initialMode: PaymentMode =
    card?.paymentMode === "cash"
      ? "cash"
      : allowedModes.includes("upi")
        ? "upi"
        : "cash";
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(initialMode);
  const [paymentConfirmed, setPaymentConfirmed] = useState(initialMode === "cash" || paymentStatus !== "paid");
  const [error, setError] = useState("");
  /** UPI ID is saved in Settings — payment modal only builds the QR from it. */
  const upiVpa = deskUpiVpa?.trim() || "";

  const feePresets = [200, 300, 500, 800, 1000];
  const linesTotal = lines.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  // UPI QR asks for what's still due — itemized total minus any online advance already taken.
  const feeAmount =
    itemized && allowItemized
      ? Math.max(0, Math.round((linesTotal - advancePaid) * 100) / 100)
      : Number(fee);
  const needsConfirm = paymentStatus === "paid" && paymentMode === "upi";

  const upiPayUrl = useMemo(
    () =>
      buildUpiPayUrl({
        vpa: upiVpa,
        payeeName: clinicName,
        amount: feeAmount,
        note: card ? `OPD Token ${card.tokenNo}` : "OPD fee",
      }),
    [upiVpa, clinicName, feeAmount, card],
  );

  const receiptLabel = gstin?.trim() ? "GST invoice" : "Receipt PDF";

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!card) return;
      if (
        paymentStatus === "paid" &&
        !(paymentMode === "cash" || (paymentMode === "upi" && allowedModes.includes("upi")))
      ) {
        throw new ApiError("That payment mode is not included in this clinic's plan.", 403);
      }
      if (needsConfirm && !paymentConfirmed) {
        throw new ApiError("Confirm payment received before saving.", 400);
      }
      let consultationFee: number;
      if (itemized && allowItemized) {
        const cleaned = lines
          .map((row) => ({
            kind: row.kind,
            description: row.description.trim() || "Item",
            amountInr: Math.max(0, Math.round(Number(row.amount) || 0)),
          }))
          .filter((row) => row.amountInr > 0 || row.description.length > 0);
        if (cleaned.length === 0) throw new ApiError("Add at least one bill line.", 400);
        const saved = await setBillingLines(card.id, cleaned);
        // Itemized total is the full bill (advance already sits on the visit separately).
        consultationFee = saved.consultationFee;
      } else {
        // Leaving itemized mode: clear stale lines so the invoice matches the single fee.
        if (card.billingLines?.length) {
          await setBillingLines(card.id, []);
        }
        const typed = fee ? parseFloat(fee) : 0;
        // With an online advance, keep the original bill on the visit; desk is closing the remainder.
        consultationFee =
          paymentStatus === "paid" && advancePaid > 0 && billFee != null && billFee > 0
            ? billFee
            : typed;
      }
      return updateAppointmentPayment(card.id, {
        consultationFee,
        paymentStatus,
        paymentMode: paymentStatus === "paid" ? paymentMode : null,
      });
    },
    onSuccess: async () => {
      await invalidateDeskQueries(queryClient);
      if (card && (paymentStatus === "paid" || paymentStatus === "free")) {
        // Receipt PDF stays one tap away; auto-popup is blocked by many browsers and surprises the desk.
        toast.success(
          card.patientName
            ? `Payment saved for ${card.patientName}. Receipt goes on WhatsApp when that message is on.`
            : "Payment saved. Receipt goes on WhatsApp when that message is on.",
        );
      }
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Failed to record payment");
    },
  });

  const payRemindMutation = useMutation({
    mutationFn: () => remindPayment(card!.id),
    onSuccess: (result) => {
      toastPayReminderResult(result);
      if (result.delivery === "failed") {
        setError(result.failReason || "WhatsApp could not send the pay reminder.");
      }
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Could not send pay reminder");
    },
  });

  const receiptMutation = useMutation({
    mutationFn: () => sendReceipt(card!.id),
    onSuccess: (result) => {
      toastReceiptResult(result, card?.patientName);
      if (result.delivery === "failed") {
        setError(result.failReason || "WhatsApp could not send the receipt.");
      }
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Could not send receipt");
    },
  });

  if (!card) return null;

  function selectMode(mode: PaymentMode) {
    setPaymentMode(mode);
    setPaymentConfirmed(mode === "cash");
    setError("");
  }

  return (
    <Modal open={Boolean(card)} onClose={onClose} title="OPD Consultation Billing">
      <div className="space-y-5">
        <div className="flex items-center justify-between p-3 rounded-xl bg-muted border border-border">
          <div>
            <div className="text-sm font-bold text-foreground dark:text-white">{card.patientName}</div>
            <div className="text-xs text-muted-foreground">
              Token #{card.tokenNo} · {card.phoneMasked || "No phone"}
            </div>
          </div>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success/15 text-success text-xs font-semibold">
            <span className="font-bold">{currencySymbol}</span>
            Billing Desk ({"India"})
          </span>
        </div>

        {error && (
          <div className="p-3 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-xl">
            {error}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-muted-foreground">
              {itemized && allowItemized ? "Bill lines" : "Consultation Fee"}
            </label>
            {allowItemized ? (
              <button
                type="button"
                className="text-[11px] font-semibold text-primary hover:underline"
                onClick={() => {
                  setItemized((prev) => !prev);
                  setPaymentConfirmed(paymentMode === "cash");
                }}
              >
                {itemized ? "Single fee" : "Add procedure / add-on"}
              </button>
            ) : null}
          </div>
          {itemized && allowItemized ? (
            <div className="space-y-2">
              {lines.map((row, index) => (
                <div key={index} className="grid gap-1.5 sm:grid-cols-[110px_1fr_88px_auto]">
                  <select
                    className={cn(inputClass, "text-xs")}
                    value={row.kind}
                    onChange={(event) => {
                      const kind = event.target.value as DraftLine["kind"];
                      setLines((prev) => prev.map((line, i) => (i === index ? { ...line, kind } : line)));
                    }}
                  >
                    <option value="consultation">Consult</option>
                    <option value="procedure">Procedure</option>
                    <option value="addon">Add-on</option>
                    <option value="other">Other</option>
                  </select>
                  <Input
                    className="text-xs"
                    value={row.description}
                    maxLength={80}
                    placeholder="Description"
                    onChange={(event) => {
                      const description = event.target.value.slice(0, 80);
                      setLines((prev) => prev.map((line, i) => (i === index ? { ...line, description } : line)));
                      setPaymentConfirmed(paymentMode === "cash");
                    }}
                  />
                  <Input
                    className="text-xs"
                    inputMode="numeric"
                    value={row.amount}
                    placeholder="₹"
                    onChange={(event) => {
                      const amount = event.target.value.replace(/[^\d.]/g, "").slice(0, 8);
                      setLines((prev) => prev.map((line, i) => (i === index ? { ...line, amount } : line)));
                      setPaymentConfirmed(paymentMode === "cash");
                    }}
                  />
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    disabled={lines.length <= 1}
                    onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  className="gap-1"
                  disabled={lines.length >= 20}
                  onClick={() =>
                    setLines((prev) => [...prev, { kind: "procedure", description: "", amount: "" }])
                  }
                >
                  <Plus className="size-3" /> Line
                </Button>
                <p className="text-xs font-semibold tabular-nums">
                  Total {currencySymbol}
                  {Math.round(linesTotal).toLocaleString("en-IN")}
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {feePresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setFee(String(preset));
                      setPaymentConfirmed(paymentMode === "cash");
                    }}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                      fee === String(preset)
                        ? "border-success bg-success/10 text-success"
                        : "border-border bg-white text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {currencySymbol}
                    {preset}
                  </button>
                ))}
              </div>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground">
                  {currencySymbol}
                </span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  className="w-full rounded-xl border border-border bg-white py-2.5 pl-8 pr-3 text-sm font-semibold"
                  value={fee}
                  onChange={(e) => {
                    setFee(e.target.value);
                    setPaymentConfirmed(paymentMode === "cash");
                  }}
                />
              </div>
            </>
          )}
        </div>

        <div className="space-y-2">
          <label className="text-xs font-semibold text-muted-foreground">Payment Status</label>
          <div className="grid grid-cols-3 gap-2">
            {(["paid", "pending", "free"] as PaymentStatus[]).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setPaymentStatus(status);
                  setPaymentConfirmed(status !== "paid" || paymentMode === "cash");
                }}
                className={cn(
                  "rounded-xl border px-2 py-2 text-xs font-semibold capitalize",
                  paymentStatus === status
                    ? "border-success bg-success/10 text-success"
                    : "border-border bg-white text-muted-foreground",
                )}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {paymentStatus === "paid" && (
          <div className="space-y-2">
            <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
              <ShieldCheck className="size-3.5" /> Collection Mode
            </label>
            <div className="grid grid-cols-2 gap-2">
                <DeskModeButton
                  active={paymentMode === "upi"}
                  locked={!allowDeskUpi}
                  lockHint="Pro"
                  onClick={() => selectMode("upi")}
                  icon={<QrCode className="w-4 h-4 mx-auto mb-1 text-info" />}
                  label="UPI (QR / App)"
                  activeClass="border-info bg-info/10 text-info font-bold"
                />
                <DeskModeButton
                  active={paymentMode === "cash"}
                  locked={false}
                  onClick={() => selectMode("cash")}
                  icon={<Banknote className="w-4 h-4 mx-auto mb-1 text-success" />}
                  label="Cash"
                  activeClass="border-success bg-success/10 text-success font-bold"
                />
              </div>
            {!allowDeskUpi ? (
              <p className="text-[11px] text-muted-foreground">UPI is on Pro. Cash works on every plan.</p>
            ) : null}
          </div>
        )}

        {paymentStatus === "paid" && paymentMode === "upi" && allowDeskUpi ? (
          <div className="rounded-xl border border-info/30 bg-info/5 p-3.5">
            <p className="text-xs font-semibold text-foreground">UPI payment QR</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Patient scans and pays {currencySymbol}
              {Number.isFinite(feeAmount) ? feeAmount : 0}. Save only after you confirm.
            </p>
            {upiVpa ? (
              <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                <UpiQrCode
                  upiPayUrl={upiPayUrl}
                  size={160}
                  emptyHint="Fee must be greater than 0 to build the QR"
                />
                <div className="min-w-0 flex-1 space-y-2 text-xs">
                  <p className="truncate font-mono text-[11px] text-muted-foreground">{upiVpa}</p>
                  <p className="text-muted-foreground">From Settings · Clinic UPI ID</p>
                  <Button
                    type="button"
                    disabled={!upiPayUrl || paymentConfirmed}
                    onClick={() => {
                      if (!upiPayUrl) {
                        setError("Fee must be greater than 0 to generate the UPI QR.");
                        return;
                      }
                      setPaymentConfirmed(true);
                      setError("");
                    }}
                    className="h-10 w-full text-xs font-semibold sm:w-auto"
                  >
                    {paymentConfirmed ? "Payment received" : "Payment received — unlock save"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-dashed border-border bg-card p-3 text-xs">
                <p className="font-semibold text-foreground">No clinic UPI ID saved</p>
                <p className="mt-1 text-muted-foreground">
                  Save the clinic UPI ID in Settings — QR uses that default.
                </p>
                <Link
                  href="/app/settings"
                  onClick={onClose}
                  className="mt-2 inline-flex h-9 items-center rounded-lg bg-primary px-3 text-[11px] font-semibold text-primary-foreground"
                >
                  Open Settings · set UPI ID
                </Link>
              </div>
            )}
          </div>
        ) : null}

        {advancePaid > 0 && card.paymentStatus === "pending" ? (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
            Online advance received: {currencySymbol}
            {advancePaid}
            {billFee != null ? ` of ${currencySymbol}${billFee}` : ""}. Collect remaining{" "}
            {currencySymbol}
            {remainingDue ?? 0} at the desk (or send WhatsApp reminder).
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border">
          {card.paymentStatus === "pending" &&
          (remainingDue ?? card.consultationFee ?? 0) > 0 &&
          card.status !== "cancelled" &&
          card.status !== "no_show" ? (
            <Button
              type="button"
              variant="outline"
              className="mr-auto gap-1.5"
              disabled={payRemindMutation.isPending}
              onClick={() => payRemindMutation.mutate()}
            >
              <MessageCircle className="size-3.5" />
              {payRemindMutation.isPending ? "Sending…" : "WhatsApp pay reminder"}
            </Button>
          ) : null}
          {card.paymentStatus === "paid" || card.paymentStatus === "free" ? (
            <>
              <Button
                type="button"
                variant="outline"
                className="mr-auto gap-1.5"
                onClick={() => {
                  void downloadInvoicePdf(card.id).catch((err) =>
                    toast.error(err instanceof ApiError ? err.message : "Could not open receipt"),
                  );
                }}
              >
                <FileText className="size-3.5" />
                {receiptLabel}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="gap-1.5"
                disabled={receiptMutation.isPending}
                onClick={() => receiptMutation.mutate()}
              >
                <MessageCircle className="size-3.5" />
                {receiptMutation.isPending ? "Sending…" : "WhatsApp receipt"}
              </Button>
            </>
          ) : null}
          <Button type="button" variant="ghost" onClick={onClose} disabled={saveMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || (needsConfirm && !paymentConfirmed)}
            className="gap-2 bg-success hover:bg-success text-white font-semibold shadow-md"
          >
            {saveMutation.isPending ? "Recording..." : "Save Payment"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function DeskModeButton({
  active,
  locked,
  lockHint,
  onClick,
  icon,
  label,
  activeClass,
}: {
  active: boolean;
  locked: boolean;
  lockHint?: string;
  onClick: () => void;
  icon: ReactNode;
  label: string;
  activeClass: string;
}) {
  return (
    <button
      type="button"
      disabled={locked}
      onClick={onClick}
      className={cn(
        "relative rounded-xl border px-2 py-2.5 text-[11px] transition-colors",
        locked
          ? "cursor-not-allowed border-border bg-muted text-muted-foreground opacity-70"
          : active
            ? activeClass
            : "border-border bg-white text-muted-foreground hover:bg-muted",
      )}
    >
      {locked ? <Lock className="absolute right-1.5 top-1.5 size-3 text-muted-foreground" /> : null}
      {icon}
      <span className="block leading-tight">{label}</span>
      {locked && lockHint ? <span className="mt-0.5 block text-[9px] font-semibold uppercase">{lockHint}</span> : null}
    </button>
  );
}
