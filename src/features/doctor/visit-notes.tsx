"use client";

import { patientHistoryKey, patientHistoryQuery, saveVisitNotes } from "@/api/patients/patients.api";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, FileText, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DictateButton } from "@/features/patients/components/patient-extras";

/**
 * The doctor's notes for this visit, saved a moment after they stop typing, so they are there
 * in the patient's history next time (they used to vanish when the next patient was called).
 */
export function VisitNotes({ appointmentId, patientId }: { appointmentId: string; patientId: string }) {
  const queryClient = useQueryClient();
  const history = useQuery(patientHistoryQuery(patientId));
  const saved = history.data?.visits.find((visit) => visit.id === appointmentId)?.notes ?? "";
  const [text, setText] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const value = text ?? saved;

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function save(next: string) {
    setState("saving");
    saveVisitNotes(appointmentId, next)
      .then(() => {
        setState("saved");
        void queryClient.invalidateQueries({ queryKey: patientHistoryKey(patientId) });
      })
      .catch(() => setState("error"));
  }

  function onChange(next: string) {
    setText(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => save(next), 900);
  }

  return (
    <div className="rounded-2xl border border-border/70 bg-muted/10 p-3">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-foreground">
          <FileText className="size-3.5 text-primary" />
          Notes
          <span
            className={cn(
              "inline-flex items-center gap-1 font-medium",
              state === "error" ? "text-destructive" : "text-muted-foreground",
            )}
            aria-live="polite"
          >
            {state === "saving" ? (
              <>
                <Loader2 className="size-3 animate-spin" /> Saving
              </>
            ) : state === "saved" ? (
              <>
                <Check className="size-3 text-success" /> Saved to history
              </>
            ) : state === "error" ? (
              "Not saved, check the connection"
            ) : (
              "Only for the clinic, saved to history"
            )}
          </span>
        </span>
        <span className="flex items-center gap-1">
        <DictateButton onText={(spoken) => onChange(value ? `${value.replace(/\s+$/, "")} ${spoken}` : spoken)} />
        {value ? (
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary"
          >
            {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
            {copied ? "Copied" : "Copy"}
          </button>
        ) : null}
        </span>
      </div>
      <textarea
        rows={3}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          if (text !== null && state !== "saved" && state !== "saving") save(text);
        }}
        placeholder="Findings, tests to order, what to check next time…"
        className="w-full resize-none rounded-xl border border-border/70 bg-background p-2.5 text-xs outline-none focus:border-primary"
      />
    </div>
  );
}
