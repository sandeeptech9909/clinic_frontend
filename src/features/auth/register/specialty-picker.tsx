"use client";

import { cn } from "@/lib/utils";
import { Check, Plus, Search, X } from "lucide-react";
import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { SPECIALTIES } from "./register-model";

/** "General Physician, Pediatrics" <-> ["General Physician", "Pediatrics"]: how the clinic stores it. */
export function parseSpecialties(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/[,·|]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function joinSpecialties(items: string[]) {
  return items.map((item) => item.trim()).filter(Boolean).join(", ");
}

const MAX = 12;

/**
 * Pick every specialty the clinic offers: tap from the common list, search it, or type your own
 * and press Enter. Shown as removable chips.
 */
export function SpecialtyPicker({
  value,
  onChange,
  inputClassName,
  inputId,
  showHint = true,
}: {
  value: string;
  onChange: (next: string) => void;
  inputClassName?: string;
  inputId?: string;
  /** The "pick all that apply" line under the box; off when the parent shows its own hint. */
  showHint?: boolean;
}) {
  const selected = parseSpecialties(value);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const has = (item: string) => selected.some((current) => current.toLowerCase() === item.toLowerCase());
  const q = query.trim().toLowerCase();
  const options = useMemo(() => SPECIALTIES.filter((item) => !q || item.toLowerCase().includes(q)), [q]);
  const custom = query.trim() && !SPECIALTIES.some((item) => item.toLowerCase() === q) && !has(query.trim()) ? query.trim() : null;

  function toggle(item: string) {
    if (has(item)) onChange(joinSpecialties(selected.filter((current) => current.toLowerCase() !== item.toLowerCase())));
    else if (selected.length < MAX) onChange(joinSpecialties([...selected, item.replace(/[,|·]/g, " ").trim()]));
    setQuery("");
    inputRef.current?.focus();
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      const exact = SPECIALTIES.find((item) => item.toLowerCase() === q);
      if (exact) toggle(exact);
      else if (custom) toggle(custom);
      else if (options.length === 1 && options[0]) toggle(options[0]);
    } else if (event.key === "Backspace" && !query && selected.length) {
      onChange(joinSpecialties(selected.slice(0, -1)));
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <div
        className={cn("flex h-auto min-h-[49px] flex-wrap items-center gap-1.5 py-2", inputClassName)}
        onClick={() => {
          setOpen(true);
          inputRef.current?.focus();
        }}
      >
        {selected.map((item) => (
          <span key={item} className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[12px] font-semibold text-primary">
            <span className="truncate">{item}</span>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                toggle(item);
              }}
              aria-label={`Remove ${item}`}
              className="rounded-full p-0.5 hover:bg-[#0f6b70]/10"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <span className="flex min-w-[9rem] flex-1 items-center gap-1.5">
          <Search className="size-3.5 shrink-0 text-[#9aabb4]" />
          <input
            ref={inputRef}
            id={inputId}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={onKey}
            placeholder={selected.length ? "Add another specialty…" : "Search or type a specialty"}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[13px] placeholder:text-muted-foreground/60"
          />
        </span>
      </div>
      {open ? (
        <div id={listId} role="listbox" aria-multiselectable="true" className="absolute right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[#dfe9ef] bg-white p-1.5 shadow-[0_18px_40px_#18374622]">
          {custom ? (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => toggle(custom)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-semibold text-[#0f6b70] hover:bg-[#f0f8f8]"
            >
              <Plus className="size-4" />
              Add &ldquo;{custom}&rdquo;
            </button>
          ) : null}
          {options.map((item) => {
            const on = has(item);
            return (
              <button
                key={item}
                type="button"
                role="option"
                aria-selected={on}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => toggle(item)}
                className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-[#f0f8f8]", on ? "font-semibold text-[#0f6b70]" : "text-[#183746]")}
              >
                <span className={cn("grid size-4 shrink-0 place-items-center rounded border", on ? "border-[#0f6b70] bg-[#0f6b70] text-white" : "border-[#c9d8df]")}>
                  {on ? <Check className="size-3" /> : null}
                </span>
                {item}
              </button>
            );
          })}
          {!options.length && !custom ? <p className="px-2.5 py-2 text-xs text-[#7a8e98]">Already added.</p> : null}
        </div>
      ) : null}
      {showHint ? (
        <p className="mt-1.5 text-[11px] text-[#7a8e98]">
          Pick all that apply, or type your own and press Enter. {selected.length >= MAX ? `Up to ${MAX}.` : ""}
        </p>
      ) : null}
    </div>
  );
}
