"use client";

import { cn } from "@/lib/utils";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

export type DoctorOption = {
  id: string;
  name: string;
  meta?: string | null;
  photoUrl?: string | null;
  /** Shown on the right of the row: "3 waiting", "On leave". */
  badge?: string | null;
  disabled?: boolean;
};

const initials = (name: string) =>
  name
    .replace(/^dr\.?\s*/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("") || "?";

function Avatar({ option, size, active }: { option: DoctorOption | undefined; size: "sm" | "md"; active?: boolean }) {
  const box = size === "md" ? "size-11 rounded-xl text-sm" : "size-9 rounded-lg text-[11px]";
  if (option?.photoUrl) {
    return <img src={option.photoUrl} alt="" className={cn(box, "shrink-0 object-cover ring-1 ring-border/70")} />;
  }
  return (
    <span className={cn(box, "grid shrink-0 place-items-center font-semibold", active ? "bg-primary text-primary-foreground" : "bg-muted text-foreground/70")}>
      {initials(option?.name ?? "?")}
    </span>
  );
}

/**
 * Choosing a doctor: the chosen one as a card, and a list to change it. On a phone the list
 * opens as a sheet from the bottom; on a larger screen it drops down under the card. Type to
 * search, arrow keys to move, Enter to pick, Escape to close.
 */
export function DoctorSelect({
  options,
  value,
  onChange,
  label = "Doctor",
  placeholder = "Choose a doctor",
  className,
}: {
  options: DoctorOption[];
  value: string | null;
  onChange: (id: string) => void;
  label?: string;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const listId = useId();
  const selected = options.find((option) => option.id === value);
  const canChange = options.length > 1;
  const showSearch = options.length > 5;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((option) => `${option.name} ${option.meta ?? ""}`.toLowerCase().includes(q)) : options;
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onMouse = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onMouse);
    // Start on the chosen doctor, and focus the search when there is one.
    setCursor(Math.max(0, options.findIndex((option) => option.id === value)));
    requestAnimationFrame(() => search.current?.focus());
    return () => document.removeEventListener("mousedown", onMouse);
  }, [open, options, value]);

  function pick(option: DoctorOption | undefined) {
    if (!option || option.disabled) return;
    onChange(option.id);
    setOpen(false);
    setQuery("");
  }

  function onKey(event: KeyboardEvent) {
    if (!open) {
      if ((event.key === "Enter" || event.key === " " || event.key === "ArrowDown") && canChange) {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor((index) => Math.min(shown.length - 1, index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      pick(shown[cursor]);
    }
  }

  return (
    <div ref={box} className={cn("relative", className)} onKeyDown={onKey}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${label}: ${selected?.name ?? placeholder}`}
        disabled={!canChange}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "flex w-full items-center gap-3 rounded-2xl border bg-card px-3 py-2.5 text-left transition-[border-color,box-shadow]",
          open ? "border-primary shadow-[0_0_0_3px] shadow-primary/12" : "border-border hover:border-foreground/20",
          canChange ? "cursor-pointer" : "cursor-default",
        )}
      >
        <Avatar option={selected} size="md" active />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-medium text-muted-foreground">{label}</span>
          <span className="block truncate text-[15px] font-semibold text-foreground">{selected?.name ?? placeholder}</span>
          {selected?.meta ? <span className="block truncate text-[12px] text-muted-foreground">{selected.meta}</span> : null}
        </span>
        {canChange ? (
          <span className="flex shrink-0 items-center gap-1 text-[12px] font-medium text-muted-foreground">
            <span className="hidden sm:inline">{options.length} doctors</span>
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          {/* Phone: dim the page behind the sheet. */}
          <div className="fixed inset-0 z-40 bg-foreground/20 sm:hidden" aria-hidden onClick={() => setOpen(false)} />
          <div
            className={cn(
              "z-50 flex flex-col overflow-hidden border border-border/70 bg-popover shadow-pop",
              "fixed inset-x-0 bottom-0 max-h-[75dvh] rounded-t-3xl pb-[env(safe-area-inset-bottom)]",
              "sm:absolute sm:inset-x-0 sm:top-full sm:bottom-auto sm:mt-2 sm:max-h-80 sm:rounded-2xl sm:pb-0",
            )}
          >
            <div className="flex items-center justify-between px-4 pt-3 pb-1 sm:hidden">
              <p className="text-sm font-semibold">Choose a doctor</p>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
                <X className="size-4" />
              </button>
            </div>
            {showSearch ? (
              <label className="mx-2 mt-2 flex h-10 items-center gap-2 rounded-xl bg-muted px-3">
                <Search className="size-4 text-muted-foreground" />
                <input
                  ref={search}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setCursor(0);
                  }}
                  placeholder="Search doctor or speciality"
                  aria-label="Search doctors"
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
                />
              </label>
            ) : null}
            <ul id={listId} role="listbox" aria-label={label} className="min-h-0 flex-1 overflow-y-auto p-1.5">
              {shown.length === 0 ? <li className="px-3 py-6 text-center text-sm text-muted-foreground">No doctor matches.</li> : null}
              {shown.map((option, index) => {
                const active = option.id === value;
                return (
                  <li key={option.id} role="option" aria-selected={active} aria-disabled={option.disabled || undefined}>
                    <button
                      type="button"
                      disabled={option.disabled}
                      onMouseEnter={() => setCursor(index)}
                      onClick={() => pick(option)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                        index === cursor ? "bg-muted" : "",
                        active && "bg-primary/8",
                      )}
                    >
                      <Avatar option={option} size="sm" active={active} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-foreground">{option.name}</span>
                        {option.meta ? <span className="block truncate text-[12px] text-muted-foreground">{option.meta}</span> : null}
                      </span>
                      {option.badge ? <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{option.badge}</span> : null}
                      {active ? <Check className="size-4 shrink-0 text-primary" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      ) : null}
    </div>
  );
}
