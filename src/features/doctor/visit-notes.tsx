"use client";

import { patientHistoryKey, patientHistoryQuery, saveVisitNotes } from "@/api/patients/patients.api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, FileText, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DictateButton } from "@/features/patients/components/patient-extras";
import { ConsultSection } from "./consult-section";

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

  const status =
    state === "saving" ? (
      <span className="inline-flex items-center gap-1">
        <Loader2 className="size-3 animate-spin" /> Saving
      </span>
    ) : state === "saved" ? (
      <span className="inline-flex items-center gap-1">
        <Check className="size-3 text-success" /> Saved to history
      </span>
    ) : state === "error" ? (
      <span className="text-destructive">Not saved, check the connection</span>
    ) : (
      "Only for the clinic"
    );

  return (
    <ConsultSection
      icon={FileText}
      title="Notes"
      className="flex flex-1 flex-col"
      bodyClassName="flex flex-1 flex-col"
      hint={<span aria-live="polite">{status}</span>}
      action={
        <>
          <DictateButton onText={(spoken) => onChange(value ? `${value.replace(/\s+$/, "")} ${spoken}` : spoken)} />
          {value ? (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(value);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12.5px] font-semibold text-primary hover:bg-primary/8"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
          ) : null}
        </>
      }
    >
      <textarea
        rows={3}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          if (text !== null && state !== "saved" && state !== "saving") save(text);
        }}
        aria-label="Visit notes"
        placeholder="Complaints, findings, what to check next time…"
        className="block min-h-24 w-full flex-1 resize-none rounded-xl bg-muted/30 px-3 py-2.5 text-[13.5px] leading-relaxed ring-1 ring-border/60 outline-none placeholder:text-muted-foreground/80 focus:bg-background focus:ring-2 focus:ring-primary/40"
      />
    </ConsultSection>
  );
}
