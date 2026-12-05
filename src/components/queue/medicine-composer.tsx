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
  brandsFor,
  medKey,
  searchMedicines,
  splitBrand,
  withBrand,
  timingLabel,
  type RxTiming,
} from "@/lib/medicines";
import { cn } from "@/lib/utils";
import { AlertTriangle, Check, Pill, Plus, Search, Sparkles, Star } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

/** `name` is the medicine itself; `brand` is optional ("" for none) and goes in front of it on the line. */
export type Draft = { name: string; brand: string; qty: string; pattern: string; timing: RxTiming | null; days: number | null; note: string };

/** Nothing pre-picked: the doctor chooses the dose, timing and days for each patient. */
export const EMPTY_DRAFT: Draft = { name: "", brand: "", qty: "", pattern: "", timing: null, days: null, note: "" };

/** What still has to be chosen before the line can be added ("SOS" needs no days). */
export function draftMissing(draft: Draft): string[] {
  return [!draft.qty.trim() && "each dose", !draft.pattern && "when", draft.pattern !== "SOS" && !draft.days && "days"].filter(Boolean) as string[];
}

/** The saved line: the old text fields stay filled (WhatsApp summary, older screens) plus the structure. */
export function draftToItem(draft: Draft): PrescriptionItem {
  const instruction = [draft.pattern, timingLabel(draft.timing), draft.note.trim()].filter(Boolean).join(" · ");
  return {
    medicineName: withBrand(draft.name, draft.brand),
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
  const { name, brand } = splitBrand(item.medicineName);
  return { ...itemToDraftRaw(item), name, brand: brand ?? "" };
}

function itemToDraftRaw(item: PrescriptionItem): Draft {
  if (item.pattern || item.timing || item.days) {
    const known = [item.pattern, timingLabel(item.timing)].filter(Boolean);
    const note = item.instruction
      .split(" · ")
      .filter((part) => !known.includes(part))
      .join(" · ");
    return { name: item.medicineName, brand: "", qty: item.dosage, pattern: item.pattern ?? "", timing: item.timing ?? null, days: item.days ?? null, note };
  }
  const days = Number(item.duration.match(/\d+/)?.[0]) || null;
  return { name: item.medicineName, brand: "", qty: item.dosage, pattern: "", timing: null, days, note: item.instruction };
}

function Chip({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={on}
      className={cn(
        "h-8 rounded-lg px-2.5 text-[12.5px] font-semibold tabular-nums ring-1 transition-colors",
        on ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-foreground ring-border hover:ring-primary/40",
      )}
    >
      {children}
    </button>
  );
}

/** One labelled row of choices; the label sits on the left on wide screens and above on a phone. */
function Row({ label, children, below }: { label: string; children: React.ReactNode; below?: React.ReactNode }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:items-start">
      <span className="pt-1.5 text-[12.5px] font-medium text-muted-foreground">{label}</span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">{children}</div>
        {below}
      </div>
    </div>
  );
}

/**
 * Add or change one medicine: search (the doctor's usual medicines first, then a built-in list,
 * brand names work), then tap quantity, dose pattern, timing and days. A preview shows the line.
 */
export function MedicineComposer({
  frequent,
  saved = [],
  submitLabel,
  doseOptional = false,
  allergies,
  editing,
  onSave,
  added = [],
  onQuickAdd,
  onCancelEdit,
  onPending,
  autoFocus,
}: {
  frequent: PrescriptionItem[];
  /** The doctor's saved medicines with their usual dose (Medicines & diagnoses page): searched first. */
  saved?: PrescriptionItem[];
  /** The add button's text; "Add to prescription" by default. */
  submitLabel?: string;
  /** The saved list: the medicine alone is enough, the dose is picked per patient. */
  doseOptional?: boolean;
  allergies: string[];
  editing: Draft | null;
  /** Returns false when the line was refused (already on the prescription), so the box keeps it. */
  onSave: (item: PrescriptionItem) => boolean | void;
  /** Medicine names already on the prescription, lower case. */
  added?: string[];
  /** A "your usual" medicine added in one tap with the dose the doctor usually writes. */
  onQuickAdd?: (item: PrescriptionItem) => boolean | void;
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
  // Set when "Add" was pressed with something still to choose: the missing rows are marked.
  const [tried, setTried] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }));

  const q = draft.name.trim().toLowerCase();
  const mine = useMemo(() => {
    const words = q.split(/\s+/).filter(Boolean);
    return saved.filter((item) => words.every((word) => item.medicineName.toLowerCase().includes(word))).slice(0, q ? 8 : 6);
  }, [saved, q]);
  const usual = useMemo(() => {
    const names = new Set(saved.map((item) => item.medicineName.trim().toLowerCase()));
    return frequent.filter((item) => !names.has(item.medicineName.trim().toLowerCase()) && (!q || item.medicineName.toLowerCase().includes(q))).slice(0, 5);
  }, [frequent, saved, q]);
  const found = useMemo(() => {
    const names = new Set([...mine, ...usual].map((item) => item.medicineName.toLowerCase()));
    return searchMedicines(draft.name).filter((row) => !names.has(row.name.toLowerCase()));
  }, [draft.name, mine, usual]);
  // One-tap chips: the saved list first, then what the doctor writes most.
  const quick = useMemo(() => {
    const seen = new Set<string>();
    return [...saved, ...frequent].filter((item) => {
      const key = item.medicineName.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [saved, frequent]);
  const clash = draft.name.trim() ? allergyClashes(draft.name, allergies) : [];
  const preview = draft.name.trim() ? draftToItem(draft) : null;
  const qtys = qtyChoices(draft.name);
  const brands = brandsFor(draft.name);
  const missing = tried ? draftMissing(draft) : [];
  const need = (what: string) => (missing.includes(what) ? <p className="mt-1 text-[12px] font-medium text-destructive">Pick {what === "when" ? "when to take it" : what === "days" ? "for how many days" : "the dose"}</p> : null);

  function pickUsual(item: PrescriptionItem) {
    setDraft(itemToDraft(item));
    setOpen(false);
  }
  function pickCatalog(name: string, brand?: string) {
    const row = MEDICINES.find((item) => item.name === name);
    if (!row) return;
    // Searched by a brand: that brand is picked (one tap removes it). Otherwise no brand.
    // Only the medicine is filled: dose, timing and days are the doctor's call for this patient.
    setDraft({ ...EMPTY_DRAFT, name: row.name, brand: brand ?? "" });
    setCustomDays(false);
    setTried(false);
    setOpen(false);
  }
  function save() {
    if (!draft.name.trim()) {
      nameRef.current?.focus();
      return;
    }
    if (!doseOptional && draftMissing(draft).length) {
      setTried(true);
      return;
    }
    if (onSave(draftToItem(draft)) === false) return;
    setTried(false);
    setDraft(EMPTY_DRAFT);
    setCustomDays(false);
    nameRef.current?.focus();
  }

  const picked = Boolean(draft.name.trim());

  return (
    <div className={cn("space-y-3 rounded-2xl p-3.5 ring-1", editing ? "bg-primary/[0.04] ring-primary/30" : "bg-muted/25 ring-border/70")}>
      {editing ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-semibold text-primary">Changing medicine {editing.name ? `· ${editing.name}` : ""}</span>
          <button type="button" onClick={onCancelEdit} className="h-7 rounded-md px-2 text-[12.5px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground">
            Cancel
          </button>
        </div>
      ) : null}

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
              if (open && mine[0] && q) pickUsual(mine[0]);
              else if (open && usual[0] && q) pickUsual(usual[0]);
              else if (open && found[0]) pickCatalog(found[0].name, found[0].brand);
              else save();
            } else if (event.key === "Escape" && open) {
              event.preventDefault();
              setOpen(false);
            }
          }}
          placeholder="Search medicine or brand (Dolo, Augmentin, Pan-D…)"
          aria-label="Medicine name"
          className={cn(inputClass, "h-11 w-full bg-card pl-9 text-[14px]", clash.length && "border-destructive")}
        />
        {open && (mine.length || usual.length || found.length) ? (
          <div className="absolute right-0 left-0 z-30 mt-1 max-h-80 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-pop">
            {mine.length ? <p className="px-2.5 pt-1.5 pb-1 text-[11.5px] font-semibold text-muted-foreground">My medicines</p> : null}
            {mine.map((item) => (
              <button
                key={`m-${item.medicineName}`}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pickUsual(item)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-muted"
              >
                <Star className="size-3.5 shrink-0 fill-primary text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{item.medicineName}</span>
                  <span className="block truncate text-[12px] text-muted-foreground">{[item.dosage, item.instruction, item.duration].filter(Boolean).join(" · ")}</span>
                </span>
                {added.includes(medKey(item.medicineName)) ? <Check className="size-4 text-success" /> : null}
                {allergyClashes(item.medicineName, allergies).length ? <AlertTriangle className="size-4 text-destructive" /> : null}
              </button>
            ))}
            {usual.length ? <p className="px-2.5 pt-1.5 pb-1 text-[11.5px] font-semibold text-muted-foreground">Your usual</p> : null}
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
                  <span className="block truncate text-[12px] text-muted-foreground">{[item.dosage, item.instruction, item.duration].filter(Boolean).join(" · ")}</span>
                </span>
                {allergyClashes(item.medicineName, allergies).length ? <AlertTriangle className="size-4 text-destructive" /> : null}
              </button>
            ))}
            {found.length ? <p className="px-2.5 pt-1.5 pb-1 text-[11.5px] font-semibold text-muted-foreground">Medicines</p> : null}
            {found.map((row) => (
              <button
                key={`c-${row.name}`}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pickCatalog(row.name, row.brand)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-muted"
              >
                <Pill className="size-3.5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-semibold">{row.name}</span>
                    {row.brand ? <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary">{row.brand}</span> : null}
                  </span>
                  <span className="block truncate text-[12px] text-muted-foreground">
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
        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-destructive">
          <AlertTriangle className="size-3.5" />
          The patient is allergic to {clash.join(", ")}. Check before adding.
        </p>
      ) : null}

      {!picked ? (
        // Nothing picked yet: the doctor's usual medicines, one tap adds with their usual dose.
        quick.length && onQuickAdd ? (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1 text-[12px] font-medium text-muted-foreground">
              <Sparkles className="size-3.5 text-warning" />
              {saved.length ? "My medicines, one tap adds it" : "Your usual, one tap adds it"}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {quick.slice(0, 10).map((item) => {
                const itemClash = allergyClashes(item.medicineName, allergies);
                const already = added.includes(medKey(item.medicineName));
                return (
                  <button
                    key={item.medicineName}
                    type="button"
                    disabled={already}
                    // Saved without a dose: open it so the doctor picks the dose for this patient.
                    onClick={() => (item.dosage.trim() || item.pattern ? onQuickAdd(item) : pickUsual(item))}
                    title={itemClash.length ? `May clash with: ${itemClash.join(", ")}` : [item.dosage, item.instruction, item.duration].filter(Boolean).join(" · ")}
                    className={cn(
                      "inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-semibold ring-1 transition-colors",
                      already
                        ? "bg-success/10 text-success ring-success/30"
                        : itemClash.length
                          ? "bg-destructive/10 text-destructive ring-destructive/40"
                          : "bg-card text-foreground ring-border hover:bg-primary/8 hover:text-primary hover:ring-primary/30",
                    )}
                  >
                    {already ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                    {item.medicineName}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-[12.5px] text-muted-foreground">{doseOptional ? "Type a few letters and pick the medicine. The dose is optional." : "Type a few letters, pick the medicine, then choose the dose."}</p>
        )
      ) : (
        <>
          <div className="space-y-2.5 border-t border-border/60 pt-3">
            {brands.length || draft.brand ? (
              <Row label="Brand" below={<p className="mt-1 text-[12px] text-muted-foreground">Optional. With a brand the line reads &quot;{withBrand(draft.name, draft.brand || brands[0] || "Brand")}&quot;.</p>}>
                <Chip on={!draft.brand} onClick={() => set({ brand: "" })}>
                  No brand
                </Chip>
                {brands.map((brand) => (
                  <Chip key={brand} on={draft.brand === brand} onClick={() => set({ brand: draft.brand === brand ? "" : brand })}>
                    {brand}
                  </Chip>
                ))}
                <Input
                  value={brands.includes(draft.brand) ? "" : draft.brand}
                  onChange={(event) => set({ brand: event.target.value.slice(0, 40) })}
                  placeholder="Other brand"
                  aria-label="Other brand"
                  className="h-8 w-32 px-2 text-[12.5px]"
                />
              </Row>
            ) : null}

            <Row label="Each dose" below={need("each dose") ?? (doseOptional ? <p className="mt-1 text-[12px] text-muted-foreground">Optional. Leave it empty and the doctor picks the dose for each patient; tap a picked one again to clear it.</p> : null)}>
              {qtys.map((qty) => (
                <Chip key={qty} on={draft.qty === qty} onClick={() => set({ qty: doseOptional && draft.qty === qty ? "" : qty })}>
                  {qty}
                </Chip>
              ))}
              <Input
                value={qtys.includes(draft.qty) ? "" : draft.qty}
                onChange={(event) => set({ qty: event.target.value })}
                placeholder="Other"
                aria-label="Other quantity"
                className="h-8 w-20 px-2 text-[12.5px]"
              />
            </Row>

            <Row label="When" below={need("when") ?? (draft.pattern ? <p className="mt-1 text-[12px] text-muted-foreground">{patternMeaning(draft.pattern)}</p> : null)}>
              {DOSE_PATTERNS.map((pattern) => (
                <Chip key={pattern} on={draft.pattern === pattern} onClick={() => set({ pattern: doseOptional && draft.pattern === pattern ? "" : pattern })} title={patternMeaning(pattern)}>
                  {pattern}
                </Chip>
              ))}
            </Row>

            <Row label="Food">
              {TIMINGS.map((timing) => (
                <Chip key={timing.value} on={draft.timing === timing.value} onClick={() => set({ timing: draft.timing === timing.value ? null : timing.value })}>
                  {timing.label}
                </Chip>
              ))}
            </Row>

            <Row label="For" below={need("days")}>
              {DURATION_DAYS.map((days) => (
                <Chip
                  key={days}
                  on={!customDays && draft.days === days}
                  onClick={() => {
                    setCustomDays(false);
                    set({ days: doseOptional && draft.days === days ? null : days });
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
                className="h-8 w-20 px-2 text-[12.5px]"
              />
            </Row>

            <Row label="Note">
              <Input
                value={draft.note}
                onChange={(event) => set({ note: event.target.value.slice(0, 120) })}
                placeholder="Optional, e.g. with warm water"
                aria-label="Extra note"
                className="h-9 w-full text-[13px]"
              />
            </Row>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <p className="min-w-0 flex-1 text-[12.5px] text-muted-foreground" aria-live="polite">
              {preview ? (
                <>
                  <span className="font-semibold text-foreground">{preview.medicineName}</span> · {[preview.dosage, preview.instruction, preview.duration].filter(Boolean).join(" · ")}
                </>
              ) : null}
            </p>
            <div className="flex shrink-0 gap-2">
              {!editing ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(EMPTY_DRAFT);
                    setCustomDays(false);
                    setTried(false);
                    nameRef.current?.focus();
                  }}
                  className="h-10 rounded-xl px-3 text-[13px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  Clear
                </button>
              ) : null}
              <button
                type="button"
                onClick={save}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-[13.5px] font-semibold text-primary-foreground hover:bg-primary/90 sm:flex-none"
              >
                {editing ? <Check className="size-4" /> : <Plus className="size-4" />}
                {editing ? "Update medicine" : (submitLabel ?? "Add to prescription")}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
