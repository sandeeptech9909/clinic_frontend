"use client";

import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import type { PatientVitals, QueueCard } from "@/api/queue/queue.api";
import { updateAppointmentVitals } from "@/api/queue/queue.api";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Activity, AlertTriangle, Heart, Thermometer, Weight, Wind } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ApiError } from "@/api/client";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { cn } from "@/lib/utils";

type VitalsModalProps = {
  card: QueueCard | null;
  onClose: () => void;
};

/** Opens fresh for each visit, so it shows that visit's saved vitals (a kept-mounted form started empty). */
export function VitalsModal({ card, onClose }: VitalsModalProps) {
  if (!card) return null;
  return <VitalsEditor key={card.id} card={card} onClose={onClose} />;
}

const asText = (value: number | null | undefined) => (value ? String(value) : "");

/** A reading outside the usual adult range gets a quiet flag, so a typo or a worrying value is seen before saving. */
function outside(value: string, low: number, high: number) {
  const number = Number(value);
  return value !== "" && Number.isFinite(number) && (number < low || number > high);
}

function VitalsEditor({ card, onClose }: { card: QueueCard; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [systolic, setSystolic] = useState(asText(card.vitals?.bpSystolic));
  const [diastolic, setDiastolic] = useState(asText(card.vitals?.bpDiastolic));
  const [pulse, setPulse] = useState(asText(card.vitals?.pulse));
  const [weight, setWeight] = useState(asText(card.vitals?.weightKg));
  const [temperature, setTemperature] = useState(asText(card.vitals?.temperatureF));
  const [spo2, setSpo2] = useState(asText(card.vitals?.spo2));
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: () => {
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
    onError: (err) => setError(err instanceof ApiError ? err.message : "Could not save the vitals. Try again."),
  });

  const bpOdd = outside(systolic, 90, 140) || outside(diastolic, 60, 90);
  const who = [card.gender ? card.gender[0]!.toUpperCase() + card.gender.slice(1) : null, card.age != null ? `${card.age} y` : null, `#${card.tokenNo}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <Modal
      open
      onClose={onClose}
      title="Vitals"
      description={`${card.patientName} · ${who}`}
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="rounded-xl" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="vitals-form" className="rounded-xl font-semibold" loading={save.isPending}>
            Save vitals
          </Button>
        </div>
      }
    >
      <form
        id="vitals-form"
        className="grid grid-cols-2 gap-3 pb-4"
        onSubmit={(event) => {
          event.preventDefault();
          setError("");
          save.mutate();
        }}
      >
        {error ? (
          <p role="alert" className="col-span-2 rounded-xl bg-destructive/10 px-3 py-2 text-[12.5px] font-medium text-destructive">
            {error}
          </p>
        ) : null}

        <Reading className="col-span-2" icon={Heart} label="Blood pressure" unit="mmHg" hint="Usual 90–140 / 60–90" odd={bpOdd}>
          <input
            autoFocus
            inputMode="numeric"
            type="number"
            aria-label="Systolic blood pressure (mmHg)"
            value={systolic}
            onChange={(e) => setSystolic(e.target.value)}
            className={cn(inputClass, "h-11 w-full text-[15px] font-semibold tabular-nums")}
          />
          <span className="text-[18px] font-semibold text-muted-foreground">/</span>
          <input
            inputMode="numeric"
            type="number"
            aria-label="Diastolic blood pressure (mmHg)"
            value={diastolic}
            onChange={(e) => setDiastolic(e.target.value)}
            className={cn(inputClass, "h-11 w-full text-[15px] font-semibold tabular-nums")}
          />
        </Reading>

        <Reading icon={Activity} label="Pulse" unit="bpm" hint="Usual 60–100" odd={outside(pulse, 60, 100)}>
          <NumberBox label="Pulse (bpm)" value={pulse} onChange={setPulse} />
        </Reading>
        <Reading icon={Wind} label="SpO₂" unit="%" hint="Usual 95–100" odd={outside(spo2, 95, 100)}>
          <NumberBox label="Blood oxygen (%)" value={spo2} onChange={setSpo2} />
        </Reading>
        <Reading icon={Thermometer} label="Temperature" unit="°F" hint="Usual 97–99" odd={outside(temperature, 97, 99.5)}>
          <NumberBox label="Temperature (°F)" value={temperature} onChange={setTemperature} decimal />
        </Reading>
        <Reading icon={Weight} label="Weight" unit="kg">
          <NumberBox label="Weight (kg)" value={weight} onChange={setWeight} decimal />
        </Reading>
        <p className="col-span-2 text-[12px] text-muted-foreground">Fill only what you measured. Saved to this visit and the patient&apos;s chart.</p>
      </form>
    </Modal>
  );
}

function NumberBox({ label, value, onChange, decimal }: { label: string; value: string; onChange: (value: string) => void; decimal?: boolean }) {
  return (
    <input
      type="number"
      inputMode={decimal ? "decimal" : "numeric"}
      step={decimal ? "0.1" : "1"}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(inputClass, "h-11 w-full text-[15px] font-semibold tabular-nums")}
    />
  );
}

function Reading({
  icon: Icon,
  label,
  unit,
  hint,
  odd,
  className,
  children,
}: {
  icon: typeof Heart;
  label: string;
  unit: string;
  hint?: string;
  odd?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0 rounded-2xl p-3 ring-1 transition-colors", odd ? "bg-warning/[0.06] ring-warning/40" : "ring-border/70", className)}>
      <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground">
        <Icon className="size-3.5 text-primary" />
        {label}
        <span className="font-normal text-muted-foreground">· {unit}</span>
      </p>
      <div className="mt-2 flex items-center gap-2">{children}</div>
      {hint ? (
        <p className={cn("mt-1.5 flex items-center gap-1 text-[11.5px]", odd ? "font-medium text-warning" : "text-muted-foreground")}>
          {odd ? <AlertTriangle className="size-3" /> : null}
          {odd ? `Outside the usual range (${hint.replace("Usual ", "")})` : hint}
        </p>
      ) : null}
    </div>
  );
}
