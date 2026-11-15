"use client";

import { ApiError } from "@/api/client";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import { setDoctorDuty } from "@/api/doctors/doctors.api";
import { cn } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

/**
 * On or off duty. Off duty, patients cannot book this doctor on WhatsApp or the QR page;
 * visits already booked stay, and the desk can still add walk-ins.
 */
export function DutySwitch({ doctorId, onDuty, className }: { doctorId: string; onDuty: boolean; className?: string }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const toggle = useMutation({
    mutationFn: (next: boolean) => setDoctorDuty(doctorId, next),
    onSuccess: async () => {
      setError("");
      await invalidateDoctorRosterQueries(queryClient);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not change duty"),
  });
  const shown = toggle.isPending ? Boolean(toggle.variables) : onDuty;
  return (
    <span className={cn("inline-flex flex-col items-end gap-0.5", className)}>
      <button
        type="button"
        role="switch"
        aria-checked={shown}
        disabled={toggle.isPending}
        onClick={() => toggle.mutate(!shown)}
        title={shown ? "Patients can book on WhatsApp and the QR page. Tap to go off duty." : "Patients cannot book now. Tap to go on duty."}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition-colors disabled:opacity-70",
          shown ? "border-success/40 bg-success/10 text-success" : "border-border bg-muted text-muted-foreground",
        )}
      >
        <span className={cn("relative h-4 w-7 rounded-full transition-colors", shown ? "bg-success" : "bg-muted-foreground/40")}>
          <span className={cn("absolute top-0.5 size-3 rounded-full bg-white shadow transition-all", shown ? "left-3.5" : "left-0.5")} />
        </span>
        {shown ? "On duty" : "Off duty"}
      </button>
      {error ? <span className="text-[10px] text-destructive">{error}</span> : null}
    </span>
  );
}
