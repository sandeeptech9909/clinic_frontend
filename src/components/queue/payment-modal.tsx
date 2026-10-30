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
  Smartphone,
  FileCheck2,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { ApiError } from "@/api/client";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { allowedDeskModes } from "@/lib/desk-payment";
import { buildUpiPayUrl, readDeskUpiVpa, upiQrImageUrl, writeDeskUpiVpa } from "@/lib/upi-pay";
import { cn } from "@/lib/utils";

type PaymentModalProps = {
  card: QueueCard | null;
  onClose: () => void;
  currencySymbol?: string;
  country?: "IN" | "US";
  allowDeskUpi?: boolean;
  allowDeskCard?: boolean;
  clinicId?: string;
  clinicName?: string;
};

export function PaymentModal({
  card,
  onClose,
  currencySymbol = "₹",
  country = "IN",
  allowDeskUpi = false,
  allowDeskCard = false,
  clinicId = "",
  clinicName = "Clinic",
}: PaymentModalProps) {
  const queryClient = useQueryClient();
  const defaultFee = country === "US" ? "50" : "500";
  const [fee, setFee] = useState<string>(
    card?.consultationFee !== null && card?.consultationFee !== undefined
      ? String(card.consultationFee)
      : defaultFee,
  );
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(card?.paymentStatus || "paid");
  const allowedModes = allowedDeskModes({ country, allowDeskUpi, allowDeskCard });
  const initialMode = card?.paymentMode && allowedModes.includes(card.paymentMode) ? card.paymentMode : "cash";
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(initialMode);
  const [paymentConfirmed, setPaymentConfirmed] = useState(initialMode === "cash" || paymentStatus !== "paid");
  const [upiVpa, setUpiVpa] = useState(() => readDeskUpiVpa(clinicId));
  const [error, setError] = useState("");

  const feePresets = country === "US" ? [25, 50, 75, 100, 150] : [200, 300, 500, 800, 1000];
  const feeAmount = Number(fee);
  const needsConfirm =
    paymentStatus === "paid" && (paymentMode === "upi" || paymentMode === "card" || paymentMode === "zelle");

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
        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">{card.patientName}</div>
            <div className="text-xs text-slate-500">
              Token #{card.tokenNo} · {card.phoneMasked || "No phone"}
            </div>
          </div>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-xs font-semibold">
            <span className="font-bold">{currencySymbol}</span>
            Billing Desk ({country === "US" ? "USA" : "India"})
          </span>
        </div>

        {error && (
          <div className="p-3 text-xs text-red-600 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl">
            {error}
          </div>
        )}

        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Consultation Fee</label>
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
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
                )}
              >
                {currencySymbol}
                {preset}
              </button>
            ))}
          </div>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
              {currencySymbol}
            </span>
            <input
              type="number"
              min="0"
              step="1"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-8 pr-3 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900"
              value={fee}
              onChange={(e) => {
                setFee(e.target.value);
                setPaymentConfirmed(paymentMode === "cash");
              }}
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Payment Status</label>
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
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                    : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
                )}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {paymentStatus === "paid" && (
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <ShieldCheck className="size-3.5" /> Collection Mode
            </label>
            {country === "US" ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <DeskModeButton
                  active={paymentMode === "cash"}
                  locked={false}
                  onClick={() => selectMode("cash")}
                  icon={<Banknote className="w-4 h-4 mx-auto mb-1 text-emerald-600" />}
                  label="Cash ($)"
                  activeClass="border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-bold"
                />
                <DeskModeButton
                  active={paymentMode === "card"}
                  locked={!allowDeskCard}
                  lockHint="Enterprise"
                  onClick={() => selectMode("card")}
                  icon={<CreditCard className="w-4 h-4 mx-auto mb-1 text-indigo-600" />}
                  label="Card / POS"
                  activeClass="border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-bold"
                />
                <DeskModeButton
                  active={paymentMode === "zelle"}
                  locked={!allowDeskUpi}
                  lockHint="Pro"
                  onClick={() => selectMode("zelle")}
                  icon={<Smartphone className="w-4 h-4 mx-auto mb-1 text-purple-600" />}
                  label="Zelle / Digital"
                  activeClass="border-purple-600 bg-purple-50 dark:bg-purple-950/40 text-purple-800 dark:text-purple-200 font-bold"
                />
                <DeskModeButton
                  active={paymentMode === "insurance"}
                  locked={!allowDeskCard}
                  lockHint="Enterprise"
                  onClick={() => selectMode("insurance")}
                  icon={<FileCheck2 className="w-4 h-4 mx-auto mb-1 text-teal-600" />}
                  label="Copay / Ins."
                  activeClass="border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 font-bold"
                />
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <DeskModeButton
                  active={paymentMode === "cash"}
                  locked={false}
                  onClick={() => selectMode("cash")}
                  icon={<Banknote className="w-4 h-4 mx-auto mb-1 text-emerald-600" />}
                  label="Cash"
                  activeClass="border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-bold"
                />
                <DeskModeButton
                  active={paymentMode === "upi"}
                  locked={!allowDeskUpi}
                  lockHint="Pro"
                  onClick={() => selectMode("upi")}
                  icon={<QrCode className="w-4 h-4 mx-auto mb-1 text-cyan-600" />}
                  label="UPI (QR / App)"
                  activeClass="border-cyan-600 bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200 font-bold"
                />
                <DeskModeButton
                  active={paymentMode === "card"}
                  locked={!allowDeskCard}
                  lockHint="Enterprise"
                  onClick={() => selectMode("card")}
                  icon={<CreditCard className="w-4 h-4 mx-auto mb-1 text-indigo-600" />}
                  label="POS / Card"
                  activeClass="border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-bold"
                />
              </div>
            )}
            {(!allowDeskUpi || !allowDeskCard) && (
              <p className="text-[11px] text-slate-500">
                {!allowDeskUpi
                  ? country === "US"
                    ? "Zelle is on Pro. Card and insurance are on Enterprise."
                    : "UPI is on Pro. Card collection is on Enterprise."
                  : country === "US"
                    ? "Card and insurance collection are on Enterprise."
                    : "Card collection is on Enterprise."}
              </p>
            )}
          </div>
        )}

        {paymentStatus === "paid" && paymentMode === "upi" && allowDeskUpi ? (
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3.5">
            <p className="text-xs font-semibold text-foreground">UPI payment QR</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Patient scans and pays {currencySymbol}
              {Number.isFinite(feeAmount) ? feeAmount : 0}. Save only after you confirm.
            </p>
            <label className="mt-3 block text-[11px] font-semibold text-muted-foreground">
              Clinic UPI ID
              <input
                className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 font-mono text-xs"
                placeholder="clinicname@upi"
                value={upiVpa}
                onChange={(e) => {
                  setUpiVpa(e.target.value);
                  setPaymentConfirmed(false);
                }}
              />
            </label>
            <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
              {upiPayUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={upiQrImageUrl(upiPayUrl)}
                  alt="UPI payment QR"
                  className="size-36 rounded-xl border border-border bg-white p-2 shadow-xs"
                />
              ) : (
                <div className="flex size-36 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 p-3 text-center">
                  <QrCode className="size-8 text-muted-foreground" />
                  <p className="mt-2 text-[11px] text-muted-foreground">Enter a valid UPI ID</p>
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-2 text-xs">
                <Button
                  type="button"
                  disabled={!upiPayUrl || paymentConfirmed}
                  onClick={() => {
                    if (!upiPayUrl) {
                      setError("Enter a valid clinic UPI ID to generate the QR.");
                      return;
                    }
                    writeDeskUpiVpa(clinicId, upiVpa);
                    setPaymentConfirmed(true);
                    setError("");
                  }}
                  className="h-10 w-full text-xs font-semibold sm:w-auto"
                >
                  {paymentConfirmed ? "Payment received" : "Payment received — unlock save"}
                </Button>
              </div>
            </div>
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

        {paymentStatus === "paid" && paymentMode === "zelle" && allowDeskUpi ? (
          <div className="rounded-xl border border-purple-500/30 bg-purple-500/5 p-3.5">
            <p className="text-xs font-semibold text-foreground">Zelle / digital collection</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Confirm the transfer of {currencySymbol}
              {Number.isFinite(feeAmount) ? feeAmount : 0} before saving.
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
              {paymentConfirmed ? "Transfer confirmed" : "Confirm transfer received"}
            </Button>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saveMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || (needsConfirm && !paymentConfirmed)}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-md"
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
          ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 opacity-70 dark:border-slate-800 dark:bg-slate-900"
          : active
            ? activeClass
            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
      )}
    >
      {locked ? <Lock className="absolute right-1.5 top-1.5 size-3 text-slate-400" /> : null}
      {icon}
      <span className="block leading-tight">{label}</span>
      {locked && lockHint ? <span className="mt-0.5 block text-[9px] font-semibold uppercase">{lockHint}</span> : null}
    </button>
  );
}
