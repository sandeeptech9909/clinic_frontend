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
  CheckCircle2,
  Lock,
  ShieldCheck,
  Smartphone,
  FileCheck2,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { ApiError } from "@/api/client";
import { allowedDeskModes } from "@/lib/desk-payment";

type PaymentModalProps = {
  card: QueueCard | null;
  onClose: () => void;
  currencySymbol?: string;
  country?: "IN" | "US";
  allowDeskUpi?: boolean;
  allowDeskCard?: boolean;
};

export function PaymentModal({
  card,
  onClose,
  currencySymbol = "₹",
  country = "IN",
  allowDeskUpi = false,
  allowDeskCard = false,
}: PaymentModalProps) {
  const queryClient = useQueryClient();
  const defaultFee = country === "US" ? "50" : "500";
  const [fee, setFee] = useState<string>(
    card?.consultationFee !== null && card?.consultationFee !== undefined
      ? String(card.consultationFee)
      : defaultFee
  );
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(card?.paymentStatus || "paid");
  const allowedModes = allowedDeskModes({ country, allowDeskUpi, allowDeskCard });
  const initialMode = card?.paymentMode && allowedModes.includes(card.paymentMode) ? card.paymentMode : "cash";
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(initialMode);
  const [error, setError] = useState("");

  const feePresets = country === "US" ? [25, 50, 75, 100, 150] : [200, 300, 500, 800, 1000];

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!card) return;
      if (paymentStatus === "paid" && !allowedModes.includes(paymentMode)) {
        throw new ApiError("That payment mode is not included in this clinic's plan.", 403);
      }
      return updateAppointmentPayment(card.id, {
        consultationFee: fee ? parseFloat(fee) : 0,
        paymentStatus,
        paymentMode: paymentStatus === "paid" ? paymentMode : null,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["queue"] });
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Failed to record payment");
    },
  });

  if (!card) return null;

  return (
    <Modal open={Boolean(card)} onClose={onClose} title="OPD Consultation Billing">
      <div className="space-y-5">
        {/* Patient banner */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {card.patientName}
            </div>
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

        {/* Fee Input & Presets */}
        <div className="space-y-2">
          <label htmlFor="consultation-fee" className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Consultation Fee ({currencySymbol})
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-base">
              {currencySymbol}
            </span>
            <input
              type="number"
              id="consultation-fee"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              className="w-full pl-8 pr-4 py-2.5 text-lg font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              placeholder={defaultFee}
            />
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {feePresets.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setFee(String(amt))}
                className={`px-3 py-1 text-xs rounded-lg font-semibold transition-all ${
                  fee === String(amt)
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                }`}
              >
                {currencySymbol}
                {amt}
              </button>
            ))}
          </div>
        </div>

        {/* Payment Status selector */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Payment Status
          </label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setPaymentStatus("paid")}
              className={`p-3 rounded-xl border text-center transition-all ${
                paymentStatus === "paid"
                  ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/20 font-bold"
                  : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
              }`}
            >
              <CheckCircle2 className="w-5 h-5 mx-auto mb-1 text-emerald-600" />
              <div className="text-xs font-bold">Collected (Paid)</div>
            </button>

            <button
              type="button"
              onClick={() => setPaymentStatus("pending")}
              className={`p-3 rounded-xl border text-center transition-all ${
                paymentStatus === "pending"
                  ? "border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 ring-2 ring-amber-500/20 font-bold"
                  : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
              }`}
            >
              <div className="w-5 h-5 mx-auto mb-1 rounded-full border-2 border-amber-500 flex items-center justify-center font-bold text-xs text-amber-600">
                {currencySymbol}
              </div>
              <div className="text-xs font-bold">Pending at Exit</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setPaymentStatus("free");
                setFee("0");
              }}
              className={`p-3 rounded-xl border text-center transition-all ${
                paymentStatus === "free"
                  ? "border-purple-500 bg-purple-50 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 ring-2 ring-purple-500/20 font-bold"
                  : "border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
              }`}
            >
              <ShieldCheck className="w-5 h-5 mx-auto mb-1 text-purple-600" />
              <div className="text-xs font-bold">Complimentary</div>
            </button>
          </div>
        </div>

        {paymentStatus === "paid" && (
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Payment Mode
            </label>
            {country === "US" ? (
              <div className="grid grid-cols-4 gap-2">
                <DeskModeButton
                  active={paymentMode === "cash"}
                  locked={false}
                  onClick={() => setPaymentMode("cash")}
                  icon={<Banknote className="w-4 h-4 mx-auto mb-1 text-emerald-600" />}
                  label="Cash ($)"
                  activeClass="border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-bold"
                />
                <DeskModeButton
                  active={paymentMode === "card"}
                  locked={!allowDeskCard}
                  lockHint="Enterprise"
                  onClick={() => setPaymentMode("card")}
                  icon={<CreditCard className="w-4 h-4 mx-auto mb-1 text-indigo-600" />}
                  label="Card / POS"
                  activeClass="border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 font-bold"
                />
                <DeskModeButton
                  active={paymentMode === "zelle"}
                  locked={!allowDeskUpi}
                  lockHint="Pro"
                  onClick={() => setPaymentMode("zelle")}
                  icon={<Smartphone className="w-4 h-4 mx-auto mb-1 text-purple-600" />}
                  label="Zelle / Digital"
                  activeClass="border-purple-600 bg-purple-50 dark:bg-purple-950/40 text-purple-800 dark:text-purple-200 font-bold"
                />
                <DeskModeButton
                  active={paymentMode === "insurance"}
                  locked={!allowDeskCard}
                  lockHint="Enterprise"
                  onClick={() => setPaymentMode("insurance")}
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
                  onClick={() => setPaymentMode("cash")}
                  icon={<Banknote className="w-4 h-4 mx-auto mb-1 text-emerald-600" />}
                  label="Cash"
                  activeClass="border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-bold"
                />
                <DeskModeButton
                  active={paymentMode === "upi"}
                  locked={!allowDeskUpi}
                  lockHint="Pro"
                  onClick={() => setPaymentMode("upi")}
                  icon={<QrCode className="w-4 h-4 mx-auto mb-1 text-cyan-600" />}
                  label="UPI (QR / App)"
                  activeClass="border-cyan-600 bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200 font-bold"
                />
                <DeskModeButton
                  active={paymentMode === "card"}
                  locked={!allowDeskCard}
                  lockHint="Enterprise"
                  onClick={() => setPaymentMode("card")}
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

        {/* Modal actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saveMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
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
      title={locked ? `${label} needs the ${lockHint ?? "higher"} plan` : label}
      className={`relative p-2.5 rounded-xl border text-center transition-all ${
        locked
          ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-500"
          : active
            ? activeClass
            : "border-slate-200 dark:border-slate-800 text-slate-600 hover:bg-slate-50"
      }`}
    >
      {icon}
      <span className="text-[11px] block">{label}</span>
      {locked ? (
        <span className="mt-1 inline-flex items-center gap-0.5 rounded-md bg-slate-200/80 px-1 py-px text-[9px] font-bold uppercase tracking-wide text-slate-500 dark:bg-slate-800">
          <Lock className="size-2.5" />
          {lockHint}
        </span>
      ) : null}
    </button>
  );
}
