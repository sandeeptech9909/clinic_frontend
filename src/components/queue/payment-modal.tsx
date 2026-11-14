"use client";

import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { PaymentMode, PaymentStatus, QueueCard } from "@/api/queue/queue.api";
import { updateAppointmentPayment } from "@/api/queue/queue.api";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  CreditCard,
  QrCode,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { ApiError } from "@/api/client";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { allowedDeskModes } from "@/lib/desk-payment";
import { UpiQrCode } from "@/components/queue/upi-qr-code";
import { buildUpiPayUrl } from "@/lib/upi-pay";
import { cn } from "@/lib/utils";
import Link from "next/link";

type PaymentModalProps = {
  card: QueueCard | null;
  onClose: () => void;
  currencySymbol?: string;
  country?: "IN";
  plan?: "starter" | "pro" | "enterprise";
  allowDeskUpi?: boolean;
  allowDeskCard?: boolean;
  clinicId?: string;
  clinicName?: string;
  deskUpiVpa?: string | null;
};

export function PaymentModal({
  card,
  onClose,
  currencySymbol = "₹",
  country = "IN",
  plan,
  allowDeskUpi = false,
  allowDeskCard = false,
  clinicId: _clinicId = "",
  clinicName = "Clinic",
  deskUpiVpa = null,
}: PaymentModalProps) {
  const queryClient = useQueryClient();
  const defaultFee = "500";
  const [fee, setFee] = useState<string>(
    card?.consultationFee !== null && card?.consultationFee !== undefined
      ? String(card.consultationFee)
      : defaultFee,
  );
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(card?.paymentStatus || "paid");
  const allowedModes = allowedDeskModes({ country, plan, allowDeskUpi, allowDeskCard });
  const initialMode = card?.paymentMode && allowedModes.includes(card.paymentMode) ? card.paymentMode : "cash";
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(initialMode);
  const [paymentConfirmed, setPaymentConfirmed] = useState(initialMode === "cash" || paymentStatus !== "paid");
  const [error, setError] = useState("");
  /** UPI ID is saved in Settings — payment modal only builds the QR from it. */
  const upiVpa = deskUpiVpa?.trim() || "";

  const feePresets = [200, 300, 500, 800, 1000];
  const feeAmount = Number(fee);
  const needsConfirm =
    paymentStatus === "paid" && (paymentMode === "upi" || paymentMode === "card");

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

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!card) return;
      if (paymentStatus === "paid" && !allowedModes.includes(paymentMode)) {
        throw new ApiError("That payment mode is not included in this clinic's plan.", 403);
      }
      if (needsConfirm && !paymentConfirmed) {
        throw new ApiError("Confirm payment received before saving.", 400);
      }
      return updateAppointmentPayment(card.id, {
        consultationFee: fee ? parseFloat(fee) : 0,
        paymentStatus,
        paymentMode: paymentStatus === "paid" ? paymentMode : null,
      });
    },
    onSuccess: async () => {
      await invalidateDeskQueries(queryClient);
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Failed to record payment");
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
          <label className="text-xs font-semibold text-muted-foreground">Consultation Fee</label>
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
            <div className="grid grid-cols-3 gap-2">
                <DeskModeButton
                  active={paymentMode === "cash"}
                  locked={false}
                  onClick={() => selectMode("cash")}
                  icon={<Banknote className="w-4 h-4 mx-auto mb-1 text-success" />}
                  label="Cash"
                  activeClass="border-success bg-success/10 text-success font-bold"
                />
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
                  active={paymentMode === "card"}
                  locked={!allowDeskCard}
                  lockHint="Pro"
                  onClick={() => selectMode("card")}
                  icon={<CreditCard className="w-4 h-4 mx-auto mb-1 text-indigo-600" />}
                  label="POS / Card"
                  activeClass="border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-bold"
                />
              </div>
            {(!allowDeskUpi || !allowDeskCard) && (
              <p className="text-[11px] text-muted-foreground">
                {!allowDeskUpi
                  ? "UPI and card are on Pro."
                  : !allowDeskCard
                      ? "Card / POS records are on Pro."
                      : null}
              </p>
            )}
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

        {paymentStatus === "paid" && paymentMode === "card" && allowDeskCard ? (
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5">
            <p className="text-xs font-semibold text-foreground">Card / POS collection</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Charge {currencySymbol}
              {Number.isFinite(feeAmount) ? feeAmount : 0} on the machine, then confirm.
            </p>
            <Button
              type="button"
              className="mt-3 h-10 text-xs font-semibold"
              disabled={paymentConfirmed}
              onClick={() => {
                setPaymentConfirmed(true);
                setError("");
              }}
            >
              {paymentConfirmed ? "Card payment confirmed" : "Confirm card payment"}
            </Button>
          </div>
        ) : null}


        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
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
