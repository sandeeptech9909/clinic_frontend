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

/** Opens fresh for each visit, so it shows that visit's saved vitals (a kept-mounted form started empty). */
export function VitalsModal({ card, onClose }: VitalsModalProps) {
  if (!card) return null;
  return <VitalsEditor key={card.id} card={card} onClose={onClose} />;
}

function VitalsEditor({ card, onClose }: VitalsModalProps) {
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
        <div className="flex items-center justify-between p-3 rounded-xl bg-muted border border-border">
          <div>
            <div className="text-sm font-bold text-foreground dark:text-white">
              {card.patientName}
            </div>
            <div className="text-xs text-muted-foreground">
              Token #{card.tokenNo} · {card.age ? `${card.age} yrs` : "Age -"} · {card.gender || "Sex -"}
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-info/15 text-info text-xs font-semibold">
            Triage Desk
          </span>
        </div>

        {error && (
          <div role="alert" className="p-3 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-xl">
            {error}
          </div>
        )}

        {/* Vitals Form Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Blood Pressure */}
          <div className="p-3.5 rounded-xl border border-border bg-white space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-destructive">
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
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-border bg-muted focus:outline-hidden focus:ring-2 focus:ring-destructive"
              />
              <span className="text-muted-foreground font-bold">/</span>
              <input
                type="number"
                aria-label="Diastolic blood pressure (mmHg)"
                placeholder="80"
                value={diastolic}
                onChange={(e) => setDiastolic(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-border bg-muted focus:outline-hidden focus:ring-2 focus:ring-destructive"
              />
              <span className="text-xs text-muted-foreground font-medium">mmHg</span>
            </div>
          </div>

          {/* Pulse Rate */}
          <div className="p-3.5 rounded-xl border border-border bg-white space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-destructive">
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
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-border bg-muted focus:outline-hidden focus:ring-2 focus:ring-destructive"
              />
              <span className="text-xs text-muted-foreground font-medium">bpm</span>
            </div>
          </div>

          {/* Temperature */}
          <div className="p-3.5 rounded-xl border border-border bg-white space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-warning">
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
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-border bg-muted focus:outline-hidden focus:ring-2 focus:ring-warning"
              />
              <span className="text-xs text-muted-foreground font-medium">°F</span>
            </div>
          </div>

          {/* Blood Oxygen SpO2 */}
          <div className="p-3.5 rounded-xl border border-border bg-white space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-info">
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
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-border bg-muted focus:outline-hidden focus:ring-2 focus:ring-info"
              />
              <span className="text-xs text-muted-foreground font-medium">%</span>
            </div>
          </div>

          {/* Weight */}
          <div className="p-3.5 rounded-xl border border-border bg-white space-y-2 sm:col-span-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-success">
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
                className="w-full px-3 py-2 text-sm font-semibold rounded-lg border border-border bg-muted focus:outline-hidden focus:ring-2 focus:ring-success"
              />
              <span className="text-xs text-muted-foreground font-medium">kg</span>
            </div>
          </div>
        </div>

        {/* Modal actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saveMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className="gap-2 bg-info hover:bg-info text-white font-semibold shadow-md"
          >
            <Save className="w-4 h-4" />
            {saveMutation.isPending ? "Saving..." : "Save Vitals"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
