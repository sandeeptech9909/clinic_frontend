"use client";

import { cn } from "@/lib/utils";
import { CalendarDays, Check, ChevronDown, Search, X } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";

/**
 * Page filters as pills: a period picker and one chip per filter. A chip that is set turns the
 * brand colour, names its choice and has an × to clear it. Menus drop down on a computer and rise
 * as a sheet on a phone. The row scrolls sideways on a phone instead of wrapping into a pile.
 */

const pill =
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const idle =
  "bg-muted/70 text-foreground/80 hover:bg-muted hover:text-foreground";
const live = "bg-primary/10 text-primary ring-1 ring-primary/25";

/** A dropdown that is a popover on sm+ and a bottom sheet on a phone. Closes on outside click and Escape. */
function Menu({
  open,
  onClose,
  title,
  children,
  align = "start",
  width = "sm:w-64",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  align?: "start" | "end";
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-foreground/20 sm:bg-transparent"
        aria-hidden
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-label={title}
        className={cn(
          "fixed inset-x-0 bottom-0 z-50 max-h-[75dvh] overflow-y-auto rounded-t-3xl border border-border/70 bg-popover p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-pop",
          "sm:absolute sm:inset-x-auto sm:top-full sm:bottom-auto sm:mt-1.5 sm:max-h-96 sm:rounded-2xl sm:pb-2",
          align === "end" ? "sm:right-0" : "sm:left-0",
          width,
        )}
      >
        <div className="flex items-center justify-between px-2 pt-1 pb-2 sm:hidden">
          <p className="text-sm font-semibold">{title}</p>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

function Option({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[13px] transition-colors hover:bg-muted",
        selected && "font-semibold text-primary",
      )}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {selected ? <Check className="size-4 shrink-0" /> : null}
    </button>
  );
}

export type FilterOption<T extends string> = {
  value: T;
  label: string;
  hint?: string;
};

/** One filter: "Doctor ▾" when open to all, "Doctor: Dr Mehta ×" once chosen. Empty string = all. */
export function FilterChip<T extends string>({
  label,
  icon: Icon,
  value,
  options,
  onChange,
  allLabel,
}: {
  label: string;
  icon?: ComponentType<{ className?: string }>;
  value: T | "";
  options: Array<FilterOption<T>>;
  onChange: (value: T | "") => void;
  /** The first row, which clears the filter ("All doctors"). */
  allLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);
  return (
    <div className="relative shrink-0">
      <span className={cn(pill, chosen ? live : idle, "pr-1.5")}>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
          className="inline-flex items-center gap-1.5"
        >
          {Icon ? <Icon className="size-3.5 opacity-80" /> : null}
          <span>
            {label}
            {chosen ? (
              <span className="font-semibold">: {chosen.label}</span>
            ) : null}
          </span>
          {!chosen ? (
            <ChevronDown
              className={cn(
                "size-3.5 opacity-60 transition-transform",
                open && "rotate-180",
              )}
            />
          ) : null}
        </button>
        {chosen ? (
          <button
            type="button"
            aria-label={`Clear ${label}`}
            onClick={() => onChange("")}
            className="grid size-5 place-items-center rounded-full hover:bg-primary/15"
          >
            <X className="size-3" />
          </button>
        ) : null}
      </span>
      <Menu open={open} onClose={() => setOpen(false)} title={label}>
        <div role="menu" aria-label={label}>
          <Option
            selected={!chosen}
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
          >
            {allLabel ?? `Any ${label.toLowerCase()}`}
          </Option>
          <div className="my-1 h-px bg-border/70" />
          {options.map((option) => (
            <Option
              key={option.value}
              selected={option.value === value}
              onClick={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              {option.label}
              {option.hint ? (
                <span className="ml-1.5 text-[11.5px] font-normal text-muted-foreground">
                  {option.hint}
                </span>
              ) : null}
            </Option>
          ))}
        </div>
      </Menu>
    </div>
  );
}

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** "1 Nov – 28 Nov", or one day when from and to match. */
export function rangeLabel(from: string, to: string) {
  return from === to
    ? shortDate(from)
    : `${shortDate(from)} – ${shortDate(to)}`;
}

/**
 * The period: a pill with the preset's name and the dates, opening a list of presets and, when
 * allowed, a custom from/to that applies on its own button (no half-typed ranges loading).
 */
export function PeriodPicker<T extends string>({
  value,
  presets,
  onChange,
  from,
  to,
  custom,
  max,
  align = "start",
}: {
  value: T;
  presets: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  from: string;
  to: string;
  /** Lets the person pick their own dates; `value` becomes `custom.value` when applied. */
  custom?: { value: T; onApply: (range: { from: string; to: string }) => void };
  max?: string;
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ from, to });
  const wasOpen = useRef(false);
  useEffect(() => {
    // Start the custom fields from the range on screen each time the menu opens.
    if (open && !wasOpen.current) setDraft({ from, to });
    wasOpen.current = open;
  }, [open, from, to]);
  const current = presets.find((preset) => preset.value === value);
  const valid = Boolean(draft.from && draft.to && draft.from <= draft.to);
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((state) => !state)}
        className={cn(pill, idle, "text-foreground")}
        title={rangeLabel(from, to)}
      >
        <CalendarDays className="size-3.5 text-primary" />
        <span className="font-semibold">{current?.label ?? "Custom"}</span>
        {/* The dates make room for one line on a laptop; a custom range always shows them. */}
        <span className={cn("text-muted-foreground", value !== custom?.value && "lg:max-xl:hidden")}>· {rangeLabel(from, to)}</span>
        <ChevronDown
          className={cn(
            "size-3.5 opacity-60 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      <Menu
        open={open}
        onClose={() => setOpen(false)}
        title="Period"
        align={align}
        width="sm:w-72"
      >
        <div role="menu" aria-label="Period">
          {presets
            .filter((preset) => preset.value !== custom?.value)
            .map((preset) => (
              <Option
                key={preset.value}
                selected={preset.value === value}
                onClick={() => {
                  onChange(preset.value);
                  setOpen(false);
                }}
              >
                {preset.label}
              </Option>
            ))}
        </div>
        {custom ? (
          <div className="mt-1 border-t border-border/70 px-2 pt-3 pb-1">
            <p className="text-[11.5px] font-medium text-muted-foreground">
              Custom dates
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="text-[11px] text-muted-foreground">
                From
                <input
                  type="date"
                  value={draft.from}
                  max={draft.to || max}
                  onChange={(event) =>
                    setDraft({ ...draft, from: event.target.value })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-2 text-[12.5px] text-foreground outline-none focus-visible:border-primary"
                />
              </label>
              <label className="text-[11px] text-muted-foreground">
                To
                <input
                  type="date"
                  value={draft.to}
                  min={draft.from}
                  max={max}
                  onChange={(event) =>
                    setDraft({ ...draft, to: event.target.value })
                  }
                  className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-2 text-[12.5px] text-foreground outline-none focus-visible:border-primary"
                />
              </label>
            </div>
            <button
              type="button"
              disabled={!valid}
              onClick={() => {
                custom.onApply(draft);
                onChange(custom.value);
                setOpen(false);
              }}
              className="mt-2.5 h-9 w-full rounded-lg bg-primary text-[12.5px] font-semibold text-primary-foreground disabled:opacity-50"
            >
              Apply dates
            </button>
          </div>
        ) : null}
      </Menu>
    </div>
  );
}

/**
 * The filter card, full width: a search box, the filter chips, and actions on the right. On a
 * phone the search takes its own line and the chips scroll sideways instead of piling up.
 */
export function FilterBar({
  children,
  onClear,
  active,
  className,
  search,
  end,
}: {
  children: ReactNode;
  onClear?: () => void;
  active?: number;
  className?: string;
  search?: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
  };
  end?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-col gap-2 rounded-lg border border-border bg-card p-2 lg:flex-row lg:flex-wrap lg:items-center",
        className,
      )}
    >
      {search ? (
        <label className="flex h-9 min-w-0 items-center gap-2 rounded-xl bg-muted/70 px-3 focus-within:ring-2 focus-within:ring-primary/20 lg:min-w-36 lg:flex-1">
          <Search className="size-3.5 shrink-0 text-muted-foreground" />
          <input
            value={search.value}
            onChange={(event) => search.onChange(event.target.value)}
            placeholder={search.placeholder}
            aria-label={search.placeholder}
            className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-muted-foreground/70"
          />
          {search.value ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => search.onChange("")}
              className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-muted"
            >
              <X className="size-3" />
            </button>
          ) : null}
        </label>
      ) : null}
      {search ? (
        <span
          className="hidden h-6 w-px shrink-0 bg-border lg:block"
          aria-hidden
        />
      ) : null}
      <div className="-mx-2 flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto px-2 [scrollbar-width:none] sm:mx-0 sm:max-w-full sm:flex-none sm:flex-wrap sm:overflow-visible sm:px-0">
        {children}
      </div>
      {(onClear && active) || end ? (
        <div className="flex shrink-0 items-center justify-end gap-2">
          {onClear && active ? (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-[12.5px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" />
              Clear all ({active})
            </button>
          ) : null}
          {end}
        </div>
      ) : null}
    </div>
  );
}
