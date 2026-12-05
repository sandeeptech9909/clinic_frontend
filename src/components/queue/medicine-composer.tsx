"use client";

import { Input, inputClass } from "@/components/ui/field";
import type { PrescriptionItem } from "@/api/queue/queue.api";
import { allergyClashes } from "@/lib/allergy";
import {
  DOSE_PATTERNS,
  DURATION_DAYS,
  MEDICINES,
  TIMINGS,
  patternMeaning,
  qtyChoices,
  searchMedicines,
  timingLabel,
  type RxTiming,
} from "@/lib/medicines";
import { cn } from "@/lib/utils";
import { AlertTriangle, Check, Pill, Plus, Search, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export type Draft = { name: string; qty: string; pattern: string; timing: RxTiming | null; days: number | null; note: string };

export const EMPTY_DRAFT: Draft = { name: "", qty: "1 Tab", pattern: "1-0-1", timing: "after_food", days: 5, note: "" };

/** The saved line: the old text fields stay filled (WhatsApp summary, older screens) plus the structure. */
export function draftToItem(draft: Draft): PrescriptionItem {
  const instruction = [draft.pattern, timingLabel(draft.timing), draft.note.trim()].filter(Boolean).join(" · ");
  return {
    medicineName: draft.name.trim(),
    dosage: draft.qty.trim(),
    duration: draft.days ? `${draft.days} Day${draft.days === 1 ? "" : "s"}` : "",
    instruction,
    pattern: draft.pattern || null,
    timing: draft.timing,
    days: draft.days,
  };
}

/** Back into the editor; older lines without structure keep their text as the note. */
export function itemToDraft(item: PrescriptionItem): Draft {
  if (item.pattern || item.timing || item.days) {
    const known = [item.pattern, timingLabel(item.timing)].filter(Boolean);
    const note = item.instruction
      .split(" · ")
      .filter((part) => !known.includes(part))
      .join(" · ");
    return { name: item.medicineName, qty: item.dosage, pattern: item.pattern ?? "", timing: item.timing ?? null, days: item.days ?? null, note };
  }
  const days = Number(item.duration.match(/\d+/)?.[0]) || null;
  return { name: item.medicineName, qty: item.dosage || "1 Tab", pattern: "", timing: null, days, note: item.instruction };
}

function Chip({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={on}
      className={cn(
        "rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors",
        on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:border-primary/40",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Add or change one medicine: search (the doctor's usual medicines first, then a built-in list,
 * brand names work), then tap quantity, dose pattern, timing and days. A preview shows the line.
 */
export function MedicineComposer({
  frequent,
  allergies,
  editing,
  onSave,
  onCancelEdit,
  onPending,
  autoFocus,
}: {
  frequent: PrescriptionItem[];
  allergies: string[];
  editing: Draft | null;
  onSave: (item: PrescriptionItem) => void;
  onCancelEdit: () => void;
  /** The medicine picked or typed here but not added yet, so saving the prescription can include it. */
  onPending?: (item: PrescriptionItem | null) => void;
  /** Put the cursor in the medicine search when it opens. */
  autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState<Draft>(editing ?? EMPTY_DRAFT);
  useEffect(() => {
    onPending?.(draft.name.trim() ? draftToItem(draft) : null);
  }, [draft, onPending]);
  useEffect(() => {
    if (autoFocus) setTimeout(() => nameRef.current?.focus(), 60);
  }, [autoFocus]);
  const [open, setOpen] = useState(false);
  const [customDays, setCustomDays] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }));

  const q = draft.name.trim().toLowerCase();
  const usual = useMemo(() => frequent.filter((item) => !q || item.medicineName.toLowerCase().includes(q)).slice(0, 5), [frequent, q]);
  const found = useMemo(() => {
    const names = new Set(usual.map((item) => item.medicineName.toLowerCase()));
    return searchMedicines(draft.name).filter((row) => !names.has(row.name.toLowerCase()));
  }, [draft.name, usual]);
  const clash = draft.name.trim() ? allergyClashes(draft.name, allergies) : [];
  const preview = draft.name.trim() ? draftToItem(draft) : null;
  const qtys = qtyChoices(draft.name);

  function pickUsual(item: PrescriptionItem) {
    setDraft(itemToDraft(item));
    setOpen(false);
  }
  function pickCatalog(name: string) {
    const row = MEDICINES.find((item) => item.name === name);
    if (!row) return;
    setDraft({ name: row.name, qty: row.qty, pattern: row.pattern, timing: row.timing, days: row.days, note: "" });
    setCustomDays(row.days != null && !(DURATION_DAYS as readonly number[]).includes(row.days));
    setOpen(false);
  }
  function save() {
    if (!draft.name.trim()) {
      nameRef.current?.focus();
      return;
    }
    onSave(draftToItem(draft));
    setDraft(EMPTY_DRAFT);
    setCustomDays(false);
    nameRef.current?.focus();
  }

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-muted/20 p-3.5">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground">
          <Pill className="size-3.5 text-success" />
          {editing ? "Change medicine" : "Add medicine"}
        </span>
        {editing ? (
          <button type="button" onClick={onCancelEdit} className="text-[11px] font-semibold text-muted-foreground hover:text-foreground">
            Cancel change
          </button>
        ) : null}
      </div>

      {/* Name with search */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={nameRef}
          value={draft.name}
          onChange={(event) => {
            set({ name: event.target.value });
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (open && usual[0] && q) pickUsual(usual[0]);
              else if (open && found[0]) pickCatalog(found[0].name);
              else save();
            } else if (event.key === "Escape") setOpen(false);
          }}
          placeholder="Search medicine or brand (Dolo, Augmentin, Pan-D…)"
          aria-label="Medicine name"
          className={cn(inputClass, "h-11 w-full pl-9 text-sm", clash.length && "border-destructive")}
        />
        {open && (usual.length || found.length) ? (
          <div className="absolute right-0 left-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-pop">
            {usual.length ? <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Your usual</p> : null}
            {usual.map((item) => (
              <button
                key={`u-${item.medicineName}`}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pickUsual(item)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-muted"
              >
                <Sparkles className="size-3.5 shrink-0 text-warning" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{item.medicineName}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{[item.dosage, item.instruction, item.duration].filter(Boolean).join(" · ")}</span>
                </span>
                {allergyClashes(item.medicineName, allergies).length ? <AlertTriangle className="size-4 text-destructive" /> : null}
              </button>
            ))}
            {found.length ? <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Medicines</p> : null}
            {found.map((row) => (
              <button
                key={`c-${row.name}`}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pickCatalog(row.name)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-muted"
              >
                <Pill className="size-3.5 shrink-0 text-success" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{row.name}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {[row.qty, row.pattern, timingLabel(row.timing), row.days ? `${row.days} days` : null].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {allergyClashes(row.name, allergies).length ? <AlertTriangle className="size-4 text-destructive" /> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {clash.length ? (
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-destructive">
          <AlertTriangle className="size-3.5" />
          The patient is allergic to {clash.join(", ")}. Check before adding.
        </p>
      ) : null}

      {/* Quantity */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 shrink-0 text-[11px] font-semibold text-muted-foreground">Each dose</span>
        {qtys.map((qty) => (
          <Chip key={qty} on={draft.qty === qty} onClick={() => set({ qty })}>
            {qty}
          </Chip>
        ))}
        <Input
          value={qtys.includes(draft.qty) ? "" : draft.qty}
          onChange={(event) => set({ qty: event.target.value })}
          placeholder="Other"
          aria-label="Other quantity"
          className="h-7 w-20 px-2 text-xs"
        />
      </div>

      {/* Pattern */}
      <div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="w-16 shrink-0 text-[11px] font-semibold text-muted-foreground">When</span>
          {DOSE_PATTERNS.map((pattern) => (
            <Chip key={pattern} on={draft.pattern === pattern} onClick={() => set({ pattern })} title={patternMeaning(pattern)}>
              {pattern}
            </Chip>
          ))}
        </div>
        {draft.pattern ? <p className="mt-1 pl-[4.4rem] text-[11px] text-muted-foreground">{patternMeaning(draft.pattern)}</p> : null}
      </div>

      {/* Timing */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 shrink-0 text-[11px] font-semibold text-muted-foreground">Food</span>
        {TIMINGS.map((timing) => (
          <Chip key={timing.value} on={draft.timing === timing.value} onClick={() => set({ timing: draft.timing === timing.value ? null : timing.value })}>
            {timing.label}
          </Chip>
        ))}
      </div>

      {/* Days */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-16 shrink-0 text-[11px] font-semibold text-muted-foreground">For</span>
        {DURATION_DAYS.map((days) => (
          <Chip
            key={days}
            on={!customDays && draft.days === days}
            onClick={() => {
              setCustomDays(false);
              set({ days });
            }}
          >
            {days} {days === 1 ? "day" : "days"}
          </Chip>
        ))}
        <Input
          type="number"
          min={1}
          max={365}
          value={customDays ? (draft.days ?? "") : ""}
          onChange={(event) => {
            setCustomDays(true);
            const value = Number(event.target.value);
            set({ days: value > 0 ? Math.min(365, value) : null });
          }}
          placeholder="Days"
          aria-label="Number of days"
          className="h-7 w-20 px-2 text-xs"
        />
      </div>

      <Input
        value={draft.note}
        onChange={(event) => set({ note: event.target.value.slice(0, 120) })}
        placeholder="Extra note (optional), e.g. with warm water"
        aria-label="Extra note"
        className="h-9 w-full text-xs"
      />

      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate rounded-lg bg-background px-2.5 py-2 text-xs text-muted-foreground" aria-live="polite">
          {preview ? (
            <>
              <span className="font-semibold text-foreground">{preview.medicineName}</span> · {[preview.dosage, preview.instruction, preview.duration].filter(Boolean).join(" · ")}
            </>
          ) : (
            "Pick a medicine to see the line"
          )}
        </p>
        <button
          type="button"
          onClick={save}
          disabled={!draft.name.trim()}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-foreground px-3.5 text-xs font-semibold text-background disabled:opacity-40"
        >
          {editing ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
          {editing ? "Update" : "Add"}
        </button>
      </div>
    </div>
  );
}
