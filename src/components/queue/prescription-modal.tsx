"use client";

import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { PrescriptionItem, QueueCard } from "@/api/queue/queue.api";
import { saveAppointmentPrescription } from "@/api/queue/queue.api";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Send, Check, Stethoscope, Sparkles } from "lucide-react";
import { useState } from "react";
import { ApiError } from "@/api/client";
import { invalidateDeskQueries } from "@/api/desk/invalidate";

type PrescriptionModalProps = {
  card: QueueCard | null;
  onClose: () => void;
};

const COMMON_DRUGS = [
  { medicineName: "Tab. Paracetamol 650mg", dosage: "1 Tab", duration: "3 Days", instruction: "TDS (3x daily after food)" },
  { medicineName: "Tab. Pantoprazole 40mg", dosage: "1 Tab", duration: "7 Days", instruction: "OD (Empty stomach morning)" },
  { medicineName: "Tab. Amox-Clav 625mg", dosage: "1 Tab", duration: "5 Days", instruction: "BD (Twice daily after food)" },
  { medicineName: "Tab. Cetirizine 10mg", dosage: "1 Tab", duration: "5 Days", instruction: "HS (Bedtime after food)" },
  { medicineName: "Tab. Azithromycin 500mg", dosage: "1 Tab", duration: "3 Days", instruction: "OD (1 hour before food)" },
  { medicineName: "Syp. Cough Relief", dosage: "10 ml", duration: "5 Days", instruction: "TDS (Thrice daily)" },
];

export function PrescriptionModal({ card, onClose }: PrescriptionModalProps) {
  const queryClient = useQueryClient();
  const [diagnosis, setDiagnosis] = useState(card?.digitalRx?.diagnosis || "");
  const [advice, setAdvice] = useState(card?.digitalRx?.advice || "");
  const [followUpDays, setFollowUpDays] = useState<number | undefined>(
    card?.digitalRx?.followUpDays ?? (card?.followUpDate ? 5 : undefined)
  );

  const [medicines, setMedicines] = useState<PrescriptionItem[]>(
    card?.digitalRx?.medicines && card.digitalRx.medicines.length > 0
      ? card.digitalRx.medicines
      : []
  );

  const [customMed, setCustomMed] = useState({
    medicineName: "",
    dosage: "1 Tab",
    duration: "5 Days",
    instruction: "BD (Twice daily after food)",
  });

  const [error, setError] = useState("");

  const addMedicine = (item: PrescriptionItem) => {
    setMedicines((prev) => [...prev, item]);
  };

  const removeMedicine = (index: number) => {
    setMedicines((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customMed.medicineName.trim()) return;
    addMedicine({
      medicineName: customMed.medicineName.trim(),
      dosage: customMed.dosage.trim(),
      duration: customMed.duration.trim(),
      instruction: customMed.instruction.trim(),
    });
    setCustomMed({
      medicineName: "",
      dosage: "1 Tab",
      duration: "5 Days",
      instruction: "BD (Twice daily after food)",
    });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!card) return;
      return saveAppointmentPrescription(card.id, {
        diagnosis: diagnosis.trim() || undefined,
        advice: advice.trim() || undefined,
        followUpDays: followUpDays && followUpDays > 0 ? followUpDays : undefined,
        medicines,
      });
    },
    onSuccess: async () => {
      await invalidateDeskQueries(queryClient);
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Failed to save prescription");
    },
  });

  if (!card) return null;

  return (
    <Modal open={Boolean(card)} onClose={onClose} title="1-Minute Digital Prescription (Rx)">
      <div className="space-y-4 max-h-[80vh] overflow-y-auto pr-1">
        {/* Patient banner */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {card.patientName}
            </div>
            <div className="text-xs text-slate-500">
              Token #{card.tokenNo} · {card.age ? `${card.age} yrs` : "Age -"} · {card.gender || "Sex -"}
            </div>
          </div>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-xs font-semibold">
            <Stethoscope className="w-3.5 h-3.5" />
            Digital Rx
          </span>
        </div>

        {error && (
          <div className="p-3 text-xs text-red-600 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl">
            {error}
          </div>
        )}

        {/* Diagnosis */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Diagnosis / Clinical Impression
          </label>
          <input
            type="text"
            placeholder="e.g. Acute Viral Bronchitis / URI, Hypertension Stage 1"
            aria-label="Diagnosis or clinical impression" value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* Quick Add Presets */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Quick 1-Tap OPD Medicines:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {COMMON_DRUGS.map((drug) => (
              <button
                key={drug.medicineName}
                type="button"
                onClick={() => addMedicine(drug)}
                className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-100 hover:bg-emerald-100 dark:bg-slate-800 dark:hover:bg-emerald-950 text-slate-700 hover:text-emerald-800 dark:text-slate-300 dark:hover:text-emerald-300 transition-colors border border-slate-200 dark:border-slate-700"
              >
                + {drug.medicineName.split(" ")[1]}
              </button>
            ))}
          </div>
        </div>

        {/* Add Custom Medicine Form */}
        <div className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Add Medicine</span>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              placeholder="Medicine Name (e.g. Tab. Dolo 650)"
              aria-label="Medicine name" value={customMed.medicineName}
              onChange={(e) => setCustomMed((prev) => ({ ...prev, medicineName: e.target.value }))}
              className="sm:col-span-2 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              placeholder="Dosage (1 Tab)"
              aria-label="Dosage" value={customMed.dosage}
              onChange={(e) => setCustomMed((prev) => ({ ...prev, dosage: e.target.value }))}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              placeholder="Duration (5 Days)"
              aria-label="Duration" value={customMed.duration}
              onChange={(e) => setCustomMed((prev) => ({ ...prev, duration: e.target.value }))}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Timing/Instruction (e.g. Twice daily after meals)"
              aria-label="Medicine timing and instructions" value={customMed.instruction}
              onChange={(e) => setCustomMed((prev) => ({ ...prev, instruction: e.target.value }))}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <Button
              type="button"
              onClick={handleAddCustom}
              className="shrink-0 text-xs px-3 py-1.5 h-auto bg-slate-800 hover:bg-slate-900 text-white"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Add
            </Button>
          </div>
        </div>

        {/* Current Prescription List */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Prescribed Items ({medicines.length})
          </label>
          {medicines.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-900/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
              No medicines added yet. Click a quick preset above or type custom.
            </div>
          ) : (
            <div className="space-y-1.5">
              {medicines.map((med, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {idx + 1}. {med.medicineName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {med.dosage} · {med.duration} · {med.instruction}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMedicine(idx)}
                    className="p-1 rounded-md text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Advice / Instructions */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            General Advice & Lab Instructions
          </label>
          <textarea
            rows={2}
            placeholder="e.g. Plenty of oral fluids, steam inhalation 2x daily. Avoid cold beverages."
            aria-label="General advice and lab instructions" value={advice}
            onChange={(e) => setAdvice(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* Follow-up Days selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Follow-Up Visit In
          </label>
          <div className="flex gap-2">
            {[3, 5, 7, 14].map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={followUpDays === d}
                onClick={() => setFollowUpDays(followUpDays === d ? undefined : d)}
                className={`px-3 py-1.5 text-xs rounded-lg font-semibold transition-all border ${
                  followUpDays === d
                    ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                    : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                }`}
              >
                {d} Days
              </button>
            ))}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
            <Send className="w-3 h-3" />
            <span>Auto-sends Rx summary to patient on WhatsApp</span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={saveMutation.isPending}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-md"
            >
              <Check className="w-4 h-4" />
              {saveMutation.isPending ? "Saving..." : "Save & Send Rx"}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
