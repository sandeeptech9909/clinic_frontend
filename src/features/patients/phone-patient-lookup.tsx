"use client";

import { patientsByPhoneQuery, type PatientByPhone } from "@/api/patients/patients.api";
import { Button } from "@/components/ui/button";
import { formatDateLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Loader2, UserPlus, Users } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

const DEBOUNCE_MS = 350;

/** Debounced copy of a value — used so we only hit the API after the desk stops typing. */
function useDebouncedValue<T>(value: T, delayMs: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/** Form-ready fields for prefilling desk forms after "Use". */
export function prefillFromPatient(patient: PatientByPhone) {
  const parts = patient.name.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: patient.firstName?.trim() || parts[0] || patient.name,
    lastName: patient.lastName?.trim() ?? (parts.length > 1 ? parts.slice(1).join(" ") : ""),
    gender: patient.gender ?? ("male" as const),
    age: patient.age != null ? String(patient.age) : "",
    guardianName: patient.guardianName?.trim() || "",
    birthDate: patient.birthDate ?? "",
  };
}

function lastVisitLine(patient: PatientByPhone) {
  const visit = patient.lastVisit;
  if (!visit) return "No visits yet";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(visit.visitDate) ? formatDateLabel(visit.visitDate) : visit.visitDate;
  return `Last visit ${date}${visit.doctorName ? ` · ${visit.doctorName}` : ""}`;
}

function profileLine(patient: PatientByPhone) {
  const bits = [
    patient.age != null ? `${patient.age} yrs` : null,
    patient.gender ? patient.gender.charAt(0).toUpperCase() + patient.gender.slice(1) : null,
  ].filter(Boolean);
  return bits.join(" · ");
}

export function PhonePatientLookup({
  phone,
  phoneCountryCode,
  selectedPatientId,
  onSelect,
  disabled = false,
  autoSelectSingle = true,
  /** Book Appointment: hide "New person" — only registered patients may book. */
  allowNewPerson = true,
  emptyHint,
  className,
  preferPatientId,
}: {
  /** Raw phone input; non-digits are stripped. Lookup starts at 10 digits. */
  phone: string;
  phoneCountryCode: string;
  selectedPatientId: string | null;
  onSelect: (patient: PatientByPhone | null, opts?: { clearForm?: boolean }) => void;
  disabled?: boolean;
  /** When the number has exactly one patient and none is selected, pick it once. Default true. */
  autoSelectSingle?: boolean;
  allowNewPerson?: boolean;
  /** Shown when the number has no patients (defaults depend on allowNewPerson). */
  emptyHint?: string;
  className?: string;
  /** Opened for a known patient (e.g. from the Patients page): select them once the number resolves. */
  preferPatientId?: string | null;
}) {
  const digits = phone.replace(/\D/g, "");
  const debouncedDigits = useDebouncedValue(digits, DEBOUNCE_MS);
  const ready = digits.length >= 10;
  const settled = ready && debouncedDigits === digits;

  const lookup = useQuery({
    ...patientsByPhoneQuery(debouncedDigits),
    enabled: debouncedDigits.length >= 10,
  });

  const lookupPatients = lookup.data?.patients;
  const patients: PatientByPhone[] = useMemo(
    () => (settled && lookup.isSuccess ? (lookupPatients ?? []) : []),
    [settled, lookup.isSuccess, lookupPatients],
  );
  const checking = !settled || lookup.isPending || (lookup.isFetching && !lookup.data);
  const failed = settled && lookup.isError;
  const resolved = ready && settled && lookup.isSuccess && !lookup.isFetching;

  // Explicit "New person" — must not look selected merely because nothing is picked yet (multi-match).
  const [choseNew, setChoseNew] = useState(false);
  useEffect(() => {
    setChoseNew(false);
  }, [debouncedDigits]);

  function selectPatient(patient: PatientByPhone | null) {
    setChoseNew(patient === null);
    // Explicit new person clears sibling details; picking an existing person prefills.
    onSelect(patient, { clearForm: patient === null });
  }

  // Auto-select a lone match once per phone number. Choosing "New person" afterwards must stick.
  const autoSelectedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!ready) autoSelectedFor.current = null;
  }, [ready]);
  useEffect(() => {
    if (!autoSelectSingle || disabled || !resolved || selectedPatientId !== null || choseNew) return;
    if (autoSelectedFor.current === debouncedDigits) return;
    const preferred = preferPatientId ? patients.find((patient) => patient.id === preferPatientId) : undefined;
    if (!preferred && patients.length !== 1) return;
    autoSelectedFor.current = debouncedDigits;
    setChoseNew(false);
    onSelect(preferred ?? patients[0]);
  }, [autoSelectSingle, disabled, resolved, selectedPatientId, choseNew, patients, debouncedDigits, onSelect, preferPatientId]);

  // A selected id that is no longer on this number (phone edited, patient deleted) must not linger.
  // Do not clear form fields via "New person" path — only drop the stale id.
  useEffect(() => {
    if (!resolved || selectedPatientId === null) return;
    if (!patients.some((patient) => patient.id === selectedPatientId)) {
      setChoseNew(false);
      // Drop the stale id only — keep what the desk already typed.
      onSelect(null, { clearForm: false });
    }
  }, [resolved, selectedPatientId, patients, onSelect]);

  if (!ready) return null;

  return (
    <section
      className={cn("rounded-2xl border border-border/80 bg-muted/15 p-3", className)}
      aria-label={`Patients on ${phoneCountryCode} ${digits}`}
      aria-busy={checking}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Users className="size-3.5 text-primary" />
          On this number
          {!checking && patients.length > 0 ? (
            <span className="rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary">
              {patients.length}
            </span>
          ) : null}
        </p>
        <span className="truncate font-mono text-[11px] text-muted-foreground">
          {phoneCountryCode} {digits}
        </span>
      </div>

      {checking ? (
        <p className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          Checking this number…
        </p>
      ) : failed ? (
        <div className="mt-2 flex flex-col gap-2 text-[11px] sm:flex-row sm:items-center sm:justify-between">
          <p className="text-destructive">
            {allowNewPerson
              ? "Couldn't check this number. You can still continue as a new patient."
              : "Couldn't check this number. Retry, or register the patient first."}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-[11px] font-semibold"
            onClick={() => void lookup.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : patients.length === 0 ? (
        <p className="mt-2 text-[11px] text-muted-foreground">
          {emptyHint ??
            (allowNewPerson
              ? "No patient on this number yet"
              : "No registered patient on this number. Register the patient first, then book.")}
        </p>
      ) : (
        <>
          {patients.length > 1 && selectedPatientId === null && !(allowNewPerson && choseNew) ? (
            <p className="mt-2 text-[11px] font-medium text-amber-800 dark:text-amber-200">
              {allowNewPerson
                ? `${patients.length} people share this number — pick who this visit is for, or add a new person.`
                : `${patients.length} people share this number — pick who this appointment is for.`}
            </p>
          ) : null}
          <ul className="mt-2 flex flex-col gap-1.5">
            {patients.map((patient) => {
              const selected = patient.id === selectedPatientId;
              const profile = profileLine(patient);
              return (
                <li
                  key={patient.id}
                  className={cn(
                    "flex flex-col gap-2 rounded-xl border bg-card p-2.5 sm:flex-row sm:items-center sm:justify-between",
                    selected ? "border-primary ring-1 ring-primary" : "border-border/70",
                  )}
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-foreground">
                      <span className="truncate">{patient.name}</span>
                      {profile ? (
                        <span className="text-[11px] font-medium text-muted-foreground">{profile}</span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {lastVisitLine(patient)}
                      <span className="mx-1">·</span>
                      <span className="font-mono font-semibold text-foreground/80">{patient.visitCount}</span>{" "}
                      {patient.visitCount === 1 ? "visit" : "visits"}
                    </p>
                  </div>
                  {selected ? (
                    <span className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg bg-primary/10 px-3 text-[11px] font-semibold text-primary">
                      <CheckCircle2 className="size-3.5" />
                      Selected
                    </span>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={disabled}
                      onClick={() => selectPatient(patient)}
                      className="h-9 shrink-0 px-4 text-[11px] font-semibold"
                    >
                      Use
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>

          {allowNewPerson ? (
            <button
              type="button"
              disabled={disabled}
              aria-pressed={choseNew}
              onClick={() => selectPatient(null)}
              className={cn(
                "mt-1.5 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed text-[11px] font-semibold transition-colors disabled:opacity-60",
                choseNew
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border/80 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <UserPlus className="size-3.5" />
              New person on this number
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
