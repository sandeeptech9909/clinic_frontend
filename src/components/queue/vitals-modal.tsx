"use client";

import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { PatientVitals, QueueCard } from "@/api/queue/queue.api";
import { updateAppointmentVitals } from "@/api/queue/queue.api";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Activity, Heart, Thermometer, Weight, Wind, Save } from "lucide-react";
import { useState } from "react";
import { ApiError } from "@/api/client";
import { invalidateDeskQueries } from "@/api/desk/invalidate";

type VitalsModalProps = {
  card: QueueCard | null;
  onClose: () => void;
};

export function VitalsModal({ card, onClose }: VitalsModalProps) {
  const queryClient = useQueryClient();
  const [systolic, setSystolic] = useState<string>(card?.vitals?.bpSystolic ? String(card.vitals.bpSystolic) : "");
  const [diastolic, setDiastolic] = useState<string>(card?.vitals?.bpDiastolic ? String(card.vitals.bpDiastolic) : "");
  const [pulse, setPulse] = useState<string>(card?.vitals?.pulse ? String(card.vitals.pulse) : "");
  const [weight, setWeight] = useState<string>(card?.vitals?.weightKg ? String(card.vitals.weightKg) : "");
  const [temperature, setTemperature] = useState<string>(card?.vitals?.temperatureF ? String(card.vitals.temperatureF) : "");
  const [spo2, setSpo2] = useState<string>(card?.vitals?.spo2 ? String(card.vitals.spo2) : "");
  const [error, setError] = useState("");

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!card) return;
      const vitals: PatientVitals = {
        bpSystolic: systolic ? parseInt(systolic, 10) : null,
        bpDiastolic: diastolic ? parseInt(diastolic, 10) : null,
        pulse: pulse ? parseInt(pulse, 10) : null,
        weightKg: weight ? parseFloat(weight) : null,
        temperatureF: temperature ? parseFloat(temperature) : null,
        spo2: spo2 ? parseInt(spo2, 10) : null,
      };
      return updateAppointmentVitals(card.id, vitals);
    },
    onSuccess: async () => {
      await invalidateDeskQueries(queryClient);
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Failed to record vitals");
    },
  });

  if (!card) return null;

  return (
    <Modal open={Boolean(card)} onClose={onClose} title="Patient Vitals Triage">
      <div className="space-y-5">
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
          <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 text-xs font-semibold">
            Triage Desk
          </span>
        </div>

        {error && (
          <div role="alert" className="p-3 text-xs text-red-600 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl">
            {error}
          </div>
        )}

        {/* Vitals Form Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Blood Pressure */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
              <Heart className="w-4 h-4" />
              <span>Blood Pressure (BP)</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                aria-label="Systolic blood pressure (mmHg)"
                placeholder="120"
                value={systolic}
                onChange={(e) => setSystolic(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-rose-500"
              />
              <span className="text-slate-400 font-bold">/</span>
              <input
                type="number"
                aria-label="Diastolic blood pressure (mmHg)"
                placeholder="80"
                value={diastolic}
                onChange={(e) => setDiastolic(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-rose-500"
              />
              <span className="text-xs text-slate-400 font-medium">mmHg</span>
            </div>
          </div>

          {/* Pulse Rate */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-red-500">
              <Activity className="w-4 h-4" />
              <span>Pulse / Heart Rate</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                aria-label="Pulse (bpm)"
                placeholder="72"
                value={pulse}
                onChange={(e) => setPulse(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-red-500"
              />
              <span className="text-xs text-slate-400 font-medium">bpm</span>
            </div>
          </div>

          {/* Temperature */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-500">
              <Thermometer className="w-4 h-4" />
              <span>Temperature</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.1"
                aria-label="Temperature (°F)"
                placeholder="98.6"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500"
              />
              <span className="text-xs text-slate-400 font-medium">°F</span>
            </div>
          </div>

          {/* Blood Oxygen SpO2 */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-600 dark:text-cyan-400">
              <Wind className="w-4 h-4" />
              <span>Blood Oxygen (SpO2)</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                aria-label="Blood oxygen (%)"
                placeholder="98"
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-cyan-500"
              />
              <span className="text-xs text-slate-400 font-medium">%</span>
            </div>
          </div>

          {/* Weight */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 sm:col-span-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <Weight className="w-4 h-4" />
              <span>Body Weight</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.1"
                aria-label="Weight (kg)"
                placeholder="65.5"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
              <span className="text-xs text-slate-400 font-medium">kg</span>
            </div>
          </div>
        </div>

        {/* Modal actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saveMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className="gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-md"
          >
            <Save className="w-4 h-4" />
            {saveMutation.isPending ? "Saving..." : "Save Vitals"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
