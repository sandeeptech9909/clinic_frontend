"use client";

import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { QueueCard } from "@/api/queue/queue.api";
import { Printer } from "lucide-react";
import { useState } from "react";
import { landingUrl } from "@/lib/apps";

type ThermalReceiptModalProps = {
  card: QueueCard | null;
  doctorName?: string;
  clinicName?: string;
  clinicSlug?: string;
  currencySymbol?: string;
  dateFormat?: "DD/MM/YYYY" | "MM/DD/YYYY";
  timezone?: string;
  onClose: () => void;
};

export function ThermalReceiptModal({
  card,
  doctorName = "Doctor",
  clinicName = "City Clinic",
  clinicSlug = "clinic",
  currencySymbol = "₹",
  dateFormat = "DD/MM/YYYY",
  timezone = "Asia/Kolkata",
  onClose,
}: ThermalReceiptModalProps) {
  const [paperWidth, setPaperWidth] = useState<"80mm" | "58mm">("80mm");

  if (!card) return null;

  const handlePrint = () => {
    window.print();
  };

  const trackUrl = `${landingUrl()}/q/${clinicSlug}?token=${card.tokenNo}`;

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=0&data=${encodeURIComponent(trackUrl)}`;

  return (
    <Modal open={Boolean(card)} onClose={onClose} title="OPD Token Receipt Slip">
      {/* Print-specific stylesheet injected into DOM */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #thermal-print-area, #thermal-print-area * {
            visibility: visible;
          }
          #thermal-print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: ${paperWidth === "58mm" ? "56mm" : "78mm"};
            margin: 0;
            padding: 8px 4px;
            background: white !important;
            color: black !important;
            font-family: monospace, -apple-system, BlinkMacSystemFont, sans-serif !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="space-y-4">
        {/* Paper format selector & toolbar */}
        <div className="flex flex-col items-stretch justify-between gap-2 p-2.5 sm:flex-row sm:items-center rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 no-print">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Format:</span>
            <div className="inline-flex min-w-0 flex-1 rounded-lg bg-slate-200 dark:bg-slate-900 p-0.5 text-xs font-medium">
              <button
                type="button"
                aria-pressed={paperWidth === "80mm"}
                onClick={() => setPaperWidth("80mm")}
                className={`min-h-10 min-w-0 flex-1 px-2 py-1 rounded-md transition-all ${
                  paperWidth === "80mm"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-bold"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                80mm (Standard POS)
              </button>
              <button
                type="button"
                aria-pressed={paperWidth === "58mm"}
                onClick={() => setPaperWidth("58mm")}
                className={`min-h-10 min-w-0 flex-1 px-2 py-1 rounded-md transition-all ${
                  paperWidth === "58mm"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-bold"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                58mm (Pocket Thermal)
              </button>
            </div>
          </div>

          <Button
            type="button"
            onClick={handlePrint}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-md active:scale-95"
          >
            <Printer className="w-4 h-4" />
            Print Slip
          </Button>
        </div>

        {/* Printable Thermal Receipt Area */}
        <div className="flex justify-center p-2 bg-slate-200/60 dark:bg-slate-950/60 rounded-2xl overflow-auto max-h-[70vh]">
          <div
            id="thermal-print-area"
            style={{ width: paperWidth === "58mm" ? "220px" : "300px" }}
            className="bg-white text-black p-5 shadow-xl border border-slate-300 font-mono text-xs leading-tight transition-all duration-200"
          >
            {/* Header */}
            <div className="text-center border-b-2 border-dashed border-black pb-3">
              <h2 className="text-base font-black uppercase tracking-tight">{clinicName}</h2>
              <p className="text-[11px] text-gray-700 font-sans mt-0.5">OPD Token Receipt</p>
              <p className="text-[10px] text-gray-600 mt-0.5">
                {new Intl.DateTimeFormat(dateFormat === "MM/DD/YYYY" ? "en-US" : "en-IN", {
                  timeZone: timezone,
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                  hour12: true,
                }).format(new Date())}
              </p>
            </div>

            {/* Emergency / VIP banner if applicable */}
            {card.priority === "emergency" && (
              <div className="my-2 py-1 bg-black text-white text-center font-black text-xs uppercase tracking-wider">
                *** EMERGENCY CASE ***
              </div>
            )}
            {card.priority === "high" && (
              <div className="my-2 py-1 border-2 border-black text-center font-black text-xs uppercase tracking-wider">
                *** VIP / PRIORITY ***
              </div>
            )}

            {/* Giant Token Box */}
            <div className="text-center my-3 py-3 border-2 border-black rounded-lg">
              <span className="text-[11px] uppercase font-bold tracking-widest text-gray-700">Token Number</span>
              <div className="text-4xl font-black tracking-tight my-1">
                #{String(card.tokenNo).padStart(2, "0")}
              </div>
              <div className="text-[11px] font-sans font-semibold mt-1">
                {doctorName}
              </div>
              <div className="text-[10px] text-gray-600 font-sans">
                {card.waitLabel ? `Wait: ~${card.waitLabel}` : "Please be seated in waiting area"}
              </div>
            </div>

            {/* Patient Info */}
            <div className="border-b border-dashed border-black pb-2 space-y-1">
              <div className="flex justify-between">
                <span className="font-bold">Patient:</span>
                <span className="min-w-0 max-w-[170px] wrap-anywhere text-right font-semibold">{card.patientName}</span>
              </div>
              {(card.age !== null && card.age !== undefined) && (
                <div className="flex justify-between">
                  <span>Age / Sex:</span>
                  <span>{card.age} yrs {card.gender ? `· ${card.gender}` : ""}</span>
                </div>
              )}
              {card.phoneMasked && (
                <div className="flex justify-between">
                  <span>Contact:</span>
                  <span>{card.phoneMasked}</span>
                </div>
              )}
              {card.timeSlot && (
                <div className="flex justify-between">
                  <span>Slot:</span>
                  <span className="font-bold">{card.timeSlot}</span>
                </div>
              )}
            </div>

            {/* Vitals Summary if available */}
            {card.vitals && Object.values(card.vitals).some((v) => v !== null && v !== undefined) && (
              <div className="border-b border-dashed border-black py-2 space-y-0.5">
                <div className="font-bold uppercase text-[10px] tracking-wider text-gray-700">Vitals Recorded:</div>
                <div className="grid grid-cols-2 gap-x-2 text-[10px]">
                  {card.vitals.bpSystolic && (
                    <div>BP: <b>{card.vitals.bpSystolic}/{card.vitals.bpDiastolic || "-"}</b></div>
                  )}
                  {card.vitals.pulse && (
                    <div>Pulse: <b>{card.vitals.pulse} bpm</b></div>
                  )}
                  {card.vitals.temperatureF && (
                    <div>Temp: <b>{card.vitals.temperatureF}°F</b></div>
                  )}
                  {card.vitals.spo2 && (
                    <div>SpO2: <b>{card.vitals.spo2}%</b></div>
                  )}
                  {card.vitals.weightKg && (
                    <div>Wt: <b>{card.vitals.weightKg} kg</b></div>
                  )}
                </div>
              </div>
            )}

            {/* OPD Consultation Billing */}
            {(card.consultationFee !== undefined && card.consultationFee !== null) && (
              <div className="border-b border-dashed border-black py-2 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-bold">Consultation Fee:</span>
                  <span className="font-black text-sm">{currencySymbol}{card.consultationFee}</span>
                </div>
                <div className="flex justify-between text-[10px] text-gray-700">
                  <span>Payment Status:</span>
                  <span className="font-bold uppercase">
                    {card.paymentStatus === "paid"
                      ? `PAID (${(card.paymentMode || "CASH").toUpperCase()})`
                      : card.paymentStatus === "free"
                      ? "COMPLIMENTARY"
                      : "PENDING"}
                  </span>
                </div>
              </div>
            )}

            {/* Live QR Tracking Code */}
            <div className="text-center py-3 border-b border-dashed border-black">
              <div className="flex justify-center mb-1">
                <img
                  src={qrImageUrl}
                  alt="Track Queue Live QR"
                  width={110}
                  height={110}
                  className="border border-black p-1 bg-white"
                />
              </div>
              <p className="text-[10px] font-black uppercase tracking-wider">Scan to Watch Queue Live</p>
              <p className="text-[9px] text-gray-600 font-sans mt-0.5">
                Check estimated wait & position on your phone
              </p>
            </div>

            {/* Footer Notice */}
            <div className="text-center pt-2 space-y-1 text-[9px] text-gray-600 font-sans">
              <p>Please be present near the chamber when your token is called.</p>
              <p className="font-mono text-[8px] text-gray-400">Powered by ClinicTurn</p>
            </div>
          </div>
        </div>

        {/* Modal footer actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 no-print">
          <Button type="button" variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button
            type="button"
            onClick={handlePrint}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
          >
            <Printer className="w-4 h-4" />
            Print (Ctrl + P)
          </Button>
        </div>
      </div>
    </Modal>
  );
}
