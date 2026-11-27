"use client";

import { actionClass } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { doctorsQuery, enforcePlanSeats } from "@/api/doctors/doctors.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Stethoscope } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export function PlanSeatPickerModal() {
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const queryClient = useQueryClient();

  const clinic = session.data?.clinic;
  const role = session.data?.role;
  const maxDoctors = clinic?.maxDoctors ?? 1;
  const exceeded = Boolean(clinic?.isDowngradedExceeded);
  const isOwner = role === "owner";

  const roster = useMemo(() => doctors.data ?? [], [doctors.data]);
  const activeDoctors = useMemo(() => roster.filter((d) => d.isActive), [roster]);
  const rosterKey = useMemo(
    () => roster.map((d) => `${d.id}:${d.isActive ? "1" : "0"}`).join("|"),
    [roster],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState("");

  const open = isOwner && exceeded && roster.length > 0 && Boolean(clinic);

  useEffect(() => {
    if (!open) return;
    const preferred = activeDoctors.slice(0, maxDoctors).map((d) => d.id);
    setSelectedIds(preferred.length > 0 ? preferred : roster.slice(0, maxDoctors).map((d) => d.id));
    setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rosterKey + maxDoctors gate resets selection
  }, [open, maxDoctors, rosterKey]);

  const mutation = useMutation({
    mutationFn: () => enforcePlanSeats(selectedIds),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: doctorsQuery.queryKey }),
      ]);
      setError("");
    },
    onError: (reason) => {
      setError(reason instanceof ApiError ? reason.message : "Could not update doctor seats.");
    },
  });

  function toggleDoctor(id: string) {
    setError("");
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= maxDoctors) {
        if (maxDoctors === 1) return [id];
        setError(`You can keep only ${maxDoctors} active doctor${maxDoctors === 1 ? "" : "s"} on this plan.`);
        return prev;
      }
      return [...prev, id];
    });
  }

  function handleConfirm() {
    if (selectedIds.length === 0) {
      setError("Select at least one doctor to keep active.");
      return;
    }
    if (selectedIds.length > maxDoctors) {
      setError(`Select at most ${maxDoctors} doctor${maxDoctors === 1 ? "" : "s"}.`);
      return;
    }
    mutation.mutate();
  }

  const inactivePreview = roster.filter((d) => !selectedIds.includes(d.id));

  return (
    <Modal
      open={open}
      onClose={() => undefined}
      dismissible={false}
      size="lg"
      title="Plan downgraded — choose active doctors"
      description={`Your ${clinic?.plan ?? "starter"} plan allows ${maxDoctors} active seat${maxDoctors === 1 ? "" : "s"}. You currently have ${clinic?.activeDoctorCount ?? activeDoctors.length} active. Pick who stays on duty; the rest become inactive.`}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2.5 text-xs text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
          <p className="leading-relaxed">
            After you confirm, setup matches this plan: extra doctors turn inactive, dedicated WhatsApp lines shut off if not included, and gated features (like review pings) stop. Queue, WhatsApp, and TV only use active seats.
          </p>
        </div>

        <ul className="flex max-h-[min(50dvh,22rem)] flex-col gap-2 overflow-y-auto overscroll-contain">
          {roster.map((doctor) => {
            const selected = selectedIds.includes(doctor.id);
            return (
              <li key={doctor.id}>
                <button
                  type="button"
                  disabled={mutation.isPending}
                  onClick={() => toggleDoctor(doctor.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors",
                    selected
                      ? "border-success/50 bg-success/10 ring-1 ring-success/25"
                      : "border-border/80 bg-muted/20 hover:bg-muted/40",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-xl text-sm font-bold",
                      selected ? "bg-success text-white" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {selected ? <Check className="size-4" /> : <Stethoscope className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">{doctor.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {doctor.specialty || "General"} · Avg {doctor.avgConsultMinutes} min
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                      selected ? "bg-success text-white" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {selected ? "Keep active" : "Will inactive"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <p className="text-xs text-muted-foreground">
          Keeping <strong className="text-foreground">{selectedIds.length}</strong> of{" "}
          <strong className="text-foreground">{maxDoctors}</strong> seat{maxDoctors === 1 ? "" : "s"}
          {inactivePreview.length > 0 ? (
            <>
              {" "}
              · {inactivePreview.length} will turn inactive
              {inactivePreview.length <= 3 ? ` (${inactivePreview.map((d) => d.name).join(", ")})` : ""}
            </>
          ) : null}
        </p>

        {error ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
            {error}
          </div>
        ) : null}

        <div className="flex justify-end border-t border-border/70 pt-3">
          <Button
            type="button"
            className={cn(actionClass, "bg-success text-white hover:bg-success")}
            disabled={mutation.isPending || selectedIds.length === 0 || selectedIds.length > maxDoctors}
            onClick={handleConfirm}
          >
            {mutation.isPending
              ? "Updating seats…"
              : maxDoctors === 1
                ? "Keep this doctor active"
                : `Keep ${selectedIds.length} doctor${selectedIds.length === 1 ? "" : "s"} active`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
