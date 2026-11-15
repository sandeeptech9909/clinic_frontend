"use client";

import { cn } from "@/lib/utils";
import { Search, X } from "lucide-react";
import { useRef } from "react";

/**
 * The one search box of the desk: an icon, a clear button, Escape to clear, and the phone's
 * "search" key. Filtering itself stays with the screen (in memory, or on the server after a pause).
 */
export function SearchInput({
  value,
  onChange,
  placeholder,
  onSubmit,
  className,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  onSubmit?: () => void;
  className?: string;
  autoFocus?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={cn("relative min-w-0 flex-1", className)}>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={input}
        className="h-[42px] w-full rounded-xl border border-border bg-background pr-9 pl-9 text-sm outline-none transition-colors placeholder:text-muted-foreground/70 hover:border-primary/40 focus:border-primary focus:ring-2 focus:ring-primary/15 sm:h-[38px] sm:text-xs [&::-webkit-search-cancel-button]:hidden"
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            onChange("");
          }
          if (event.key === "Enter") onSubmit?.();
        }}
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
          aria-label="Clear search"
          className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}
