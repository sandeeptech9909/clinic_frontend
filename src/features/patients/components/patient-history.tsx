"use client";

import { PatientCareSection } from "./patient-care";
import { AbhaCard } from "./patient-extras";
import { LabReportsSection } from "./lab-reports";
import { Input, inputClass } from "@/components/ui/field";
import { ConsultSection, SectionAction } from "@/features/doctor/consult-section";

import { ApiError } from "@/api/client";
import {
  patientHistoryKey,
  patientHistoryQuery,
  savePatientMedical,
  type PatientHistory,
  type PatientMedical,
} from "@/api/patients/patients.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { BLOOD_GROUPS, COMMON_ALLERGIES, COMMON_CONDITIONS } from "@/lib/allergy";
import { formatClinicDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ChevronDown,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  ClipboardList,
  Droplet,
  FileText,
  HeartPulse,
  History,
  Pencil,
  Plus,
  ShieldCheck,
  Stethoscope,
  X,
} from "lucide-react";
import { useState, type KeyboardEvent } from "react";

type Visit = PatientHistory["visits"][number];
type TrendPoint = PatientHistory["vitalsTrend"][number];

/**
 * The strip a doctor must never miss: allergies in red, long-term conditions, blood group.
 * Shown above the patient on the doctor's screen and at the top of the history.
 */
export function MedicalAlert({ patientId, compact = false, readOnly = false, onOpenHistory }: { patientId: string; compact?: boolean; readOnly?: boolean; onOpenHistory?: () => void }) {
  const history = useQuery(patientHistoryQuery(patientId));
  const [editing, setEditing] = useState(false);
  if (history.isPending) return <Skeleton className="h-11 w-full rounded-xl" />;
  if (history.isError || !history.data) return null;
  const { medical, summary } = history.data;
  const hasAllergy = medical.allergies.length > 0;
  if (compact) {
    // On the doctor's desk: the same card as every other part of the visit.
    return (
      <>
        <ConsultSection
          icon={hasAllergy ? AlertTriangle : ShieldCheck}
          title="Allergies"
          hint={hasAllergy ? null : medical.updatedAt ? "None known" : "Not recorded yet"}
          tone={hasAllergy ? "danger" : "default"}
          action={<SectionAction icon={medical.updatedAt ? Pencil : Plus} label={medical.updatedAt ? "Edit" : "Add"} onClick={() => setEditing(true)} />}
          className="h-full"
          bodyClassName="grid grid-cols-3 gap-2"
        >
          {/* Three tiles, like the vitals beside it, so both cards read the same. */}
          <MedicalTile label="Allergies" value={hasAllergy ? medical.allergies.join(", ") : medical.updatedAt ? "None" : "—"} tone={hasAllergy ? "danger" : undefined} />
          <MedicalTile label="Conditions" value={medical.conditions.length ? medical.conditions.join(", ") : "—"} tone={medical.conditions.length ? "warning" : undefined} />
          <MedicalTile label="Blood group" value={medical.bloodGroup ?? "—"} />
        </ConsultSection>
        <MedicalEditor patientId={patientId} medical={medical} open={editing} onClose={() => setEditing(false)} />
      </>
    );
  }
  return (
    <div className="space-y-2">
      <div
        className={cn(
          "flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 text-xs",
          hasAllergy ? "border-destructive/40 bg-destructive/10" : "border-border/70 bg-muted/20",
        )}
      >
        {hasAllergy ? (
          <span className="inline-flex items-center gap-1.5 font-bold text-destructive">
            <AlertTriangle className="size-4 shrink-0" />
            Allergic to: {medical.allergies.join(", ")}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 font-semibold text-muted-foreground">
            <ShieldCheck className="size-4 shrink-0" />
            {medical.updatedAt ? "No known allergies" : "Allergies not recorded yet"}
          </span>
        )}
        {medical.conditions.map((condition) => (
          <span key={condition} className="rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 font-semibold text-warning">
            {condition}
          </span>
        ))}
        {medical.bloodGroup ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2 py-0.5 font-semibold text-foreground">
            <Droplet className="size-3 text-destructive" />
            {medical.bloodGroup}
          </span>
        ) : null}
        <span className="ml-auto flex items-center gap-3">
          {readOnly ? null : (
            <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
              {medical.updatedAt ? <Pencil className="size-3" /> : <Plus className="size-3" />}
              {medical.updatedAt ? "Edit" : "Add"}
            </button>
          )}
          {onOpenHistory ? (
            <button type="button" onClick={onOpenHistory} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
              <History className="size-3" />
              History{summary.visitCount ? ` (${summary.visitCount})` : ""}
            </button>
          ) : null}
        </span>
      </div>
      {!compact && medical.note ? <p className="rounded-xl bg-muted/30 px-3 py-2 text-xs text-muted-foreground">{medical.note}</p> : null}
      <MedicalEditor patientId={patientId} medical={medical} open={editing} onClose={() => setEditing(false)} />
    </div>
  );
}

function TagInput({
  label,
  values,
  onChange,
  suggestions,
  placeholder,
  tone,
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  suggestions: string[];
  placeholder: string;
  tone: "danger" | "warn";
}) {
  const [draft, setDraft] = useState("");
  const has = (value: string) => values.some((item) => item.toLowerCase() === value.toLowerCase());
  const add = (value: string) => {
    const clean = value.trim();
    if (!clean || has(clean)) return;
    onChange([...values, clean]);
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add(draft);
      setDraft("");
    } else if (event.key === "Backspace" && !draft && values.length) {
      onChange(values.slice(0, -1));
    }
  };
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-foreground">{label}</p>
      <div className="flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border border-border bg-background px-2 py-1.5 focus-within:border-primary">
        {values.map((value) => (
          <span
            key={value}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
              tone === "danger" ? "bg-destructive/10 text-destructive" : "bg-warning/10 text-warning",
            )}
          >
            {value}
            <button type="button" onClick={() => onChange(values.filter((item) => item !== value))} aria-label={`Remove ${value}`}>
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKey}
          onBlur={() => {
            add(draft);
            setDraft("");
          }}
          placeholder={values.length ? "Add more…" : placeholder}
          className="min-w-[8rem] flex-1 bg-transparent px-1 py-1 text-sm outline-none"
        />
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {suggestions.filter((item) => !has(item)).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => add(item)}
            className="rounded-full border border-border bg-muted/30 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
          >
            + {item}
          </button>
        ))}
      </div>
    </div>
  );
}

function MedicalEditor({ patientId, medical, open, onClose }: { patientId: string; medical: PatientMedical; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [allergies, setAllergies] = useState(medical.allergies);
  const [conditions, setConditions] = useState(medical.conditions);
  const [bloodGroup, setBloodGroup] = useState(medical.bloodGroup ?? "");
  const [note, setNote] = useState(medical.note ?? "");
  const [noAllergies, setNoAllergies] = useState(Boolean(medical.updatedAt) && medical.allergies.length === 0);
  const save = useMutation({
    mutationFn: () => savePatientMedical(patientId, { allergies: noAllergies ? [] : allergies, conditions, bloodGroup: bloodGroup || null, note: note.trim() || null }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: patientHistoryKey(patientId) });
      toast.success("Medical details saved");
      onClose();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save. Try again."),
  });
  const canSave = noAllergies || allergies.length > 0 || conditions.length > 0 || bloodGroup || note.trim();
  return (
    <Modal
      open={open}
      title="Allergies and conditions"
      description="The doctor sees this before every visit. A medicine that matches an allergy is flagged on the prescription."
      onClose={onClose}
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={() => save.mutate()} disabled={!canSave || save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className={cn(noAllergies && "pointer-events-none opacity-40")}>
          <TagInput
            label="Allergies"
            values={allergies}
            onChange={setAllergies}
            suggestions={COMMON_ALLERGIES}
            placeholder="Type a medicine or food, press Enter"
            tone="danger"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={noAllergies}
            onChange={(event) => {
              setNoAllergies(event.target.checked);
              if (event.target.checked) setAllergies([]);
            }}
            className="size-4 accent-[var(--primary)]"
          />
          The patient has no known allergies
        </label>
        <TagInput
          label="Long-term conditions"
          values={conditions}
          onChange={setConditions}
          suggestions={COMMON_CONDITIONS}
          placeholder="Diabetes, High BP, Thyroid…"
          tone="warn"
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[160px_1fr]">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-foreground">Blood group</p>
            <select value={bloodGroup} onChange={(event) => setBloodGroup(event.target.value)} className={cn(inputClass, "h-11 w-full")}>
              <option value="">Not known</option>
              {BLOOD_GROUPS.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </select>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-foreground">Note for the doctor (optional)</p>
            <Input
              value={note}
              onChange={(event) => setNote(event.target.value.slice(0, 500))}
              placeholder="e.g. Past surgery, regular medicines"
              className="h-11 w-full"
            />
          </div>
        </div>
        {medical.updatedAt ? (
          <p className="text-[11px] text-muted-foreground">
            Last updated by {medical.updatedByName ?? "staff"} on {formatClinicDate(medical.updatedAt.slice(0, 10))}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/** A tiny line chart of one vital over the visits. */
function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${28 - ((value - min) / range) * 24}`).join(" ");
  return (
    <svg viewBox="0 0 100 32" className="h-8 w-full" preserveAspectRatio="none" aria-hidden>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function TrendCard({ label, unit, points, pick, format }: { label: string; unit: string; points: TrendPoint[]; pick: (point: TrendPoint) => number | null | undefined; format?: (point: TrendPoint) => string }) {
  const series = points.filter((point) => pick(point) != null);
  if (!series.length) return null;
  const last = series.at(-1)!;
  const prev = series.at(-2);
  const delta = prev ? (pick(last) ?? 0) - (pick(prev) ?? 0) : 0;
  return (
    <div className="rounded-xl border border-border/70 bg-card p-3">
      <p className="text-[12px] font-medium text-muted-foreground">{label}</p>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
        <span className="text-lg font-bold tabular-nums text-foreground">{format ? format(last) : pick(last)}</span>
        <span className="text-[11px] text-muted-foreground">{unit}</span>
        {prev && delta !== 0 ? (
          <span className={cn("ml-auto inline-flex items-center text-[11px] font-semibold", delta > 0 ? "text-warning" : "text-success")}>
            {delta > 0 ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
            {Math.abs(Math.round(delta * 10) / 10)}
          </span>
        ) : null}
      </div>
      <div className="mt-1 text-primary">
        <Sparkline values={series.map((point) => pick(point) as number)} />
      </div>
      <p className="text-[10px] text-muted-foreground">
        {series.length} reading{series.length === 1 ? "" : "s"} · last {formatClinicDate(last.visitDate, "DD/MM/YYYY", { monthName: true })}
      </p>
    </div>
  );
}

function VitalChips({ vitals }: { vitals: Visit["vitals"] }) {
  if (!vitals) return null;
  const chips = [
    vitals.bpSystolic ? `BP ${vitals.bpSystolic}/${vitals.bpDiastolic ?? "—"}` : null,
    vitals.pulse ? `Pulse ${vitals.pulse}` : null,
    vitals.spo2 ? `SpO2 ${vitals.spo2}%` : null,
    vitals.temperatureF ? `${vitals.temperatureF}°F` : null,
    vitals.weightKg ? `${vitals.weightKg} kg` : null,
  ].filter(Boolean);
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map((chip) => (
        <span key={chip} className="rounded-lg bg-muted/40 px-2 py-0.5 text-[11px] font-semibold text-foreground">
          {chip}
        </span>
      ))}
    </div>
  );
}

/** One visit in the history: a one-line summary that opens to the full record. */
function VisitCard({ visit, current, defaultOpen = false }: { visit: Visit; current: boolean; defaultOpen?: boolean }) {
  const rx = visit.rx;
  const empty = !rx?.diagnosis && !rx?.complaints && !rx?.medicines.length && !rx?.advice && !visit.notes && !visit.vitals;
  const [open, setOpen] = useState(defaultOpen && !empty);
  const medicineCount = rx?.medicines.length ?? 0;
  const summary = empty
    ? "Nothing recorded"
    : [rx?.diagnosis || rx?.complaints || null, medicineCount ? `${medicineCount} ${medicineCount === 1 ? "medicine" : "medicines"}` : null, visit.vitals ? "vitals" : null, visit.notes ? "notes" : null]
        .filter(Boolean)
        .join(" · ");
  return (
    <li className="relative pl-7">
      <span className={cn("absolute top-4 left-0 grid size-4 place-items-center rounded-full border-2", current ? "border-primary bg-primary" : "border-primary/40 bg-card")} />
      <div className={cn("overflow-hidden rounded-xl border", current ? "border-primary/40 bg-primary/[0.04]" : "border-border/70 bg-card")}>
        <button
          type="button"
          disabled={empty}
          aria-expanded={empty ? undefined : open}
          onClick={() => setOpen((value) => !value)}
          className={cn("flex w-full items-center gap-3 px-3.5 py-3 text-left", empty ? "cursor-default" : "hover:bg-muted/40")}
        >
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
              <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                <CalendarDays className="size-3.5 text-primary" />
                {formatClinicDate(visit.visitDate, "DD/MM/YYYY", { monthName: true, includeWeekday: true })}
              </span>
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Stethoscope className="size-3.5" />
                {visit.doctorName || "Doctor"}
              </span>
              {current ? <span className="rounded-md bg-primary px-1.5 py-0.5 text-[10.5px] font-bold text-primary-foreground">Today</span> : null}
            </span>
            <span className={cn("mt-0.5 block truncate text-[13px]", empty ? "text-muted-foreground" : "font-medium text-foreground")}>{summary}</span>
          </span>
          {empty ? null : (
            <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-primary">
              {open ? "Hide" : "Show"}
              <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
            </span>
          )}
        </button>
        {open && !empty ? (
          <div className="space-y-2.5 border-t border-border/60 px-3.5 py-3 text-[13px]">
            {rx?.complaints ? (
              <p>
                <span className="font-medium text-muted-foreground">Complaints: </span>
                {rx.complaints}
              </p>
            ) : null}
            {rx?.diagnosis ? (
              <p>
                <span className="font-medium text-muted-foreground">Diagnosis: </span>
                <span className="font-semibold text-foreground">{rx.diagnosis}</span>
              </p>
            ) : null}
            {rx?.medicines.length ? (
              <ol className="divide-y divide-border/50 rounded-lg bg-muted/30">
                {rx.medicines.map((medicine, index) => (
                  <li key={`${medicine.medicineName}-${index}`} className="flex items-baseline gap-2 px-3 py-2">
                    <span className="w-4 shrink-0 text-[12px] text-muted-foreground tabular-nums">{index + 1}.</span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-foreground">{medicine.medicineName}</span>
                      <span className="block text-[12px] text-muted-foreground">{[medicine.dosage, medicine.instruction, medicine.duration].filter(Boolean).join(" · ")}</span>
                    </span>
                  </li>
                ))}
              </ol>
            ) : null}
            {rx?.advice ? (
              <p>
                <span className="font-medium text-muted-foreground">Advice: </span>
                {rx.advice}
              </p>
            ) : null}
            <VitalChips vitals={visit.vitals} />
            {visit.notes ? (
              <p className="flex gap-1.5 rounded-lg bg-muted/30 px-3 py-2 text-[12.5px] text-foreground">
                <FileText className="mt-0.5 size-3.5 shrink-0 text-primary" />
                <span className="whitespace-pre-wrap">{visit.notes}</span>
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** Everything the clinic knows about this patient's health, newest visit first. */
/** `readOnly`: the history to read during a visit, with nothing to add or change (that is on the patient page). */
export function PatientHistoryView({ patientId, currentVisitId, readOnly = false }: { patientId: string; currentVisitId?: string | null; readOnly?: boolean }) {
  const history = useQuery(patientHistoryQuery(patientId));
  if (history.isPending) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-11 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }
  if (history.isError || !history.data) {
    return <p className="text-sm text-destructive">{history.error instanceof ApiError ? history.error.message : "Could not load the history."}</p>;
  }
  const { visits, vitalsTrend, summary } = history.data;
  const past = visits;
  return (
    <div className="space-y-5">
      <MedicalAlert patientId={patientId} readOnly={readOnly} />
      {readOnly ? null : <AbhaCard patientId={patientId} />}

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-border/70 bg-card p-3">
          <p className="text-[12px] font-medium text-muted-foreground">Visits</p>
          <p className="mt-1 text-lg font-bold tabular-nums">{summary.visitCount}</p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card p-3">
          <p className="text-[12px] font-medium text-muted-foreground">Patient since</p>
          <p className="mt-1 text-sm font-bold">{summary.firstVisit ? formatClinicDate(summary.firstVisit, "DD/MM/YYYY", { monthName: true }) : "—"}</p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card p-3">
          <p className="text-[12px] font-medium text-muted-foreground">Last diagnosis</p>
          <p className="mt-1 truncate text-sm font-bold" title={summary.lastDiagnosis ?? undefined}>
            {summary.lastDiagnosis ?? "—"}
          </p>
        </div>
      </div>

      {vitalsTrend.length ? (
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground">
            <Activity className="size-3.5 text-destructive" />
            Vitals over time
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <TrendCard label="BP" unit="mmHg" points={vitalsTrend} pick={(p) => p.bpSystolic} format={(p) => `${p.bpSystolic}/${p.bpDiastolic ?? "—"}`} />
            <TrendCard label="Weight" unit="kg" points={vitalsTrend} pick={(p) => p.weightKg} />
            <TrendCard label="Pulse" unit="bpm" points={vitalsTrend} pick={(p) => p.pulse} />
            <TrendCard label="SpO2" unit="%" points={vitalsTrend} pick={(p) => p.spo2} />
          </div>
        </section>
      ) : null}

      <LabReportsSection patientId={patientId} readOnly={readOnly} />

      {readOnly ? null : <PatientCareSection patientId={patientId} />}

      <section>
        <h3 className="mb-3 flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground">
          <ClipboardList className="size-3.5 text-primary" />
          Visits
        </h3>
        {past.length ? (
          <ol className="relative space-y-3 before:absolute before:top-2 before:bottom-2 before:left-[7px] before:w-0.5 before:bg-border">
            {past.map((visit) => (
              // The latest earlier visit starts open: it is the one the doctor usually wants.
              <VisitCard key={visit.id} visit={visit} current={visit.id === currentVisitId} defaultOpen={visit.id === past.find((row) => row.id !== currentVisitId)?.id} />
            ))}
          </ol>
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-4 py-8 text-center">
            <HeartPulse className="size-6 text-muted-foreground" />
            <p className="text-sm font-semibold">First visit</p>
            <p className="text-xs text-muted-foreground">Diagnosis, medicines, vitals and notes from each visit will show here.</p>
          </div>
        )}
      </section>
    </div>
  );
}

/** The history in a side panel, for the doctor's screen and the queue. */
export function PatientHistoryDrawer({
  patientId,
  patientName,
  currentVisitId,
  open,
  onClose,
}: {
  patientId: string | null;
  patientName?: string;
  currentVisitId?: string | null;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal open={open && Boolean(patientId)} title={patientName ? `${patientName} · history` : "Patient history"} onClose={onClose} size="xl" placement="right">
      {patientId ? <PatientHistoryView patientId={patientId} currentVisitId={currentVisitId} readOnly /> : null}
    </Modal>
  );
}

function MedicalTile({ label, value, tone }: { label: string; value: string; tone?: "danger" | "warning" }) {
  return (
    <span
      title={value}
      className={cn(
        "min-w-0 rounded-xl px-3 py-2 ring-1",
        tone === "danger" ? "bg-destructive/[0.07] ring-destructive/40" : tone === "warning" ? "bg-warning/[0.07] ring-warning/40" : "bg-muted/40 ring-border/50",
      )}
    >
      <span className="block truncate text-[11.5px] text-muted-foreground">{label}</span>
      <span className={cn("block truncate text-[15px] leading-tight font-semibold", tone === "danger" ? "text-destructive" : tone === "warning" ? "text-warning" : "text-foreground")}>{value}</span>
    </span>
  );
}
