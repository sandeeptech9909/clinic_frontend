"use client";

import { LocalQr } from "@/components/local-qr";

import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import type { QueueCard } from "@/api/queue/queue.api";
import { useRevealedPhone } from "@/api/patients/phone";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle, Printer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { landingUrl } from "@/lib/apps";

type ThermalReceiptModalProps = {
  card: QueueCard | null;
  doctorName?: string;
  doctorId?: string;
  clinicName?: string;
  clinicSlug?: string;
  clinicAddress?: string | null;
  clinicPhone?: string | null;
  currencySymbol?: string;
  dateFormat?: "DD/MM/YYYY";
  timezone?: string;
  onClose: () => void;
};

export function ThermalReceiptModal({
  card,
  doctorName = "Doctor",
  doctorId,
  clinicName = "City Clinic",
  clinicSlug = "clinic",
  clinicAddress = null,
  clinicPhone = null,
  currencySymbol = "₹",
  timezone = "Asia/Kolkata",
  onClose,
}: ThermalReceiptModalProps) {
  // A slip with the fee is a money receipt, which must show the doctor's registration number.
  const doctors = useQuery({ ...doctorsQuery, enabled: Boolean(card) });
  const registrationNumber = doctors.data?.find((row) => row.id === (doctorId ?? card?.doctorId))?.registrationNumber?.trim();
  const [paperWidth, setPaperWidth] = useState<"80mm" | "58mm">("80mm");
  const [sharing, setSharing] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const slipRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, width: 0, height: 0 });
  const { phone: revealedPhone, reveal } = useRevealedPhone(card?.patientId ?? "");

  useEffect(() => {
    const frame = frameRef.current;
    const slip = slipRef.current;
    if (!card || !frame || !slip) return;
    const measure = () => {
      const naturalW = slip.offsetWidth;
      const naturalH = slip.offsetHeight;
      const availW = frame.clientWidth;
      const availH = frame.clientHeight;
      if (!naturalW || !naturalH || !availW || !availH) return;
      const scale = Math.min(1, availW / naturalW, availH / naturalH);
      setFit((current) => {
        if (Math.abs(current.scale - scale) < 0.01 && Math.abs(current.height - naturalH * scale) < 1) return current;
        return { scale, width: naturalW * scale, height: naturalH * scale };
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(slip);
    return () => observer.disconnect();
  }, [card, paperWidth]);

  if (!card) return null;

  const handlePrint = () => {
    window.print();
  };

  // Include doctorId so the live page opens the same lane as this token (WhatsApp links already do).
  const trackUrl = doctorId
    ? `${landingUrl()}/q/${clinicSlug}/${doctorId}?token=${card.tokenNo}`
    : `${landingUrl()}/q/${clinicSlug}?token=${card.tokenNo}`;

  const shareText = [
    `${clinicName}`,
    clinicAddress?.trim() || null,
    clinicPhone?.trim() ? `Phone: ${clinicPhone.trim()}` : null,
    `Token #${String(card.tokenNo).padStart(2, "0")} · ${doctorName}`,
    card.patientName ? `Patient: ${card.patientName}` : null,
    card.timeSlot ? `Slot: ${card.timeSlot}` : null,
    `Show this at the desk.`,
    `Live queue: ${trackUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  const handleShareWhatsApp = async () => {
    setSharing(true);
    try {
      let digits = (revealedPhone || "").replace(/\D/g, "");
      if (!digits && card.patientId) {
        try {
          const result = await reveal.mutateAsync();
          digits = (result.phone || "").replace(/\D/g, "");
        } catch {
          // Fall back to chooser if reveal is blocked (e.g. doctor role).
        }
      }
      if (digits.startsWith("91") && digits.length > 10) digits = digits.slice(-10);
      const to = digits.length === 10 ? `91${digits}` : digits.length >= 10 ? digits : "";
      const url = to
        ? `https://wa.me/${to}?text=${encodeURIComponent(shareText)}`
        : `https://wa.me/?text=${encodeURIComponent(shareText)}`;
      window.open(url, "_blank", "noopener,noreferrer");
    } finally {
      setSharing(false);
    }
  };


  return (
    <Modal open={Boolean(card)} onClose={onClose} title="OPD Token Receipt Slip" scrollable={false}>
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
            width: ${paperWidth === "58mm" ? "56mm" : "78mm"} !important;
            height: auto !important;
            margin: 0;
            padding: 8px 4px;
            transform: none !important;
            background: white !important;
            color: black !important;
            font-family: monospace, -apple-system, BlinkMacSystemFont, sans-serif !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="flex h-full min-h-0 flex-col gap-2">
        <div className="flex shrink-0 items-center gap-2 no-print">
          <div className="inline-flex min-w-0 flex-1 rounded-lg bg-slate-200 p-0.5 text-xs font-medium dark:bg-slate-900">
            <button
              type="button"
              aria-pressed={paperWidth === "80mm"}
              aria-label="80mm standard POS"
              onClick={() => setPaperWidth("80mm")}
              className={`h-9 min-w-0 flex-1 rounded-md px-2 ${
                paperWidth === "80mm"
                  ? "bg-white font-bold text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              80mm
            </button>
            <button
              type="button"
              aria-pressed={paperWidth === "58mm"}
              aria-label="58mm pocket thermal"
              onClick={() => setPaperWidth("58mm")}
              className={`h-9 min-w-0 flex-1 rounded-md px-2 ${
                paperWidth === "58mm"
                  ? "bg-white font-bold text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              58mm
            </button>
          </div>
          <Button type="button" variant="ghost" className="h-10 shrink-0 px-4" onClick={onClose}>
            Close
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-10 shrink-0 gap-2 px-3"
            disabled={sharing || reveal.isPending}
            onClick={() => void handleShareWhatsApp()}
          >
            <MessageCircle className="size-4" />
            {sharing || reveal.isPending ? "…" : "Share"}
          </Button>
          <Button
            type="button"
            onClick={handlePrint}
            className="h-10 shrink-0 gap-2 bg-success px-4 font-semibold text-white hover:bg-success"
          >
            <Printer className="size-4" />
            Print
          </Button>
        </div>

        <div ref={frameRef} className="flex max-h-[calc(94dvh-12.5rem)] min-h-0 flex-1 items-start justify-center overflow-hidden rounded-2xl bg-slate-200/60 p-2 dark:bg-slate-950/60">
          <div style={fit.height ? { width: fit.width, height: fit.height } : undefined}>
          <div
            ref={slipRef}
            id="thermal-print-area"
            style={{ width: paperWidth === "58mm" ? "220px" : "300px", transform: `scale(${fit.scale})`, transformOrigin: "top left" }}
            className="bg-white text-black p-4 shadow-xl border border-slate-300 font-mono text-xs leading-tight"
          >
            {/* Header */}
            <div className="text-center border-b-2 border-dashed border-black pb-3">
              <h2 className="text-base font-black uppercase tracking-tight">{clinicName}</h2>
              <p className="text-[11px] text-gray-700 font-sans mt-0.5">OPD Token Receipt</p>
              {clinicAddress ? (
                <p className="mt-0.5 text-[9px] leading-snug text-gray-600 font-sans">{clinicAddress}</p>
              ) : null}
              {clinicPhone ? (
                <p className="mt-0.5 text-[9px] text-gray-600 font-sans">{clinicPhone}</p>
              ) : null}
              <p className="text-[10px] text-gray-600 mt-0.5">
                {new Intl.DateTimeFormat("en-IN", {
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
                *** HIGH PRIORITY ***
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
              {registrationNumber ? <div className="text-[10px] font-sans">Reg. No. {registrationNumber}</div> : null}
              <div className="text-[10px] text-gray-600 font-sans">
                {card.caseId && <div>Case ID · {card.caseId}</div>}
                {card.priority === "emergency" ? "Emergency priority" : card.waitLabel ? `Wait: ~${card.waitLabel}` : "Please be seated in waiting area"}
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
                <LocalQr
                  value={trackUrl}
                  alt="Track Queue Live QR"
                  size={110}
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
        </div>
      </div>
    </Modal>
  );
}
