"use client";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useIsMobile } from "@/lib/use-is-mobile";
import { cn } from "@/lib/utils";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useState, type ReactNode } from "react";

type ListToolbarProps = {
  search: string;
  onSearch: (value: string) => void;
  placeholder: string;
  onSubmit?: () => void;
  /** Filter controls. Inline on larger screens, inside a side drawer on phones. */
  filters?: ReactNode;
  /** Extra links/buttons that live in the sheet on phones. */
  secondary?: ReactNode;
  /** Always-visible context controls (date, doctor). Own row on phones. */
  quick?: ReactNode;
  /** Main action. Pass a compact (icon-only on phones) button. */
  primary?: ReactNode;
  activeCount?: number;
  onReset?: () => void;
  filterTitle?: string;
  className?: string;
};

export function ListToolbar({
  search,
  onSearch,
  placeholder,
  onSubmit,
  filters,
  secondary,
  quick,
  primary,
  activeCount = 0,
  onReset,
  filterTitle = "Filters",
  className,
}: ListToolbarProps) {
  const mobile = useIsMobile();
  const [sheetOpen, setSheetOpen] = useState(false);
  const hasSheet = Boolean(filters || secondary);

  const searchBox = (
    <div className="relative min-w-0 flex-1 sm:min-w-[200px] sm:max-w-md xl:max-w-lg">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        className="h-[42px] w-full rounded-lg sm:h-[38px] border border-border bg-background pl-9 pr-8 text-xs outline-none placeholder:text-muted-foreground/60 focus:border-primary focus:ring-2 focus:ring-primary/15"
        type="search"
        inputMode="search"
        enterKeyHint="search"
        placeholder={placeholder}
        aria-label={placeholder}
        value={search}
        onChange={(event) => onSearch(event.target.value)}
      />
      {search ? (
        <button
          type="button"
          onClick={() => onSearch("")}
          aria-label="Clear search"
          className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  );

  const body = mobile ? (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        {searchBox}
        {hasSheet ? (
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-label={activeCount ? `Filters (${activeCount} active)` : "Filters"}
            className={cn(
              "relative grid size-[42px] shrink-0 place-items-center rounded-lg border bg-card text-foreground",
              activeCount ? "border-primary/50 text-primary" : "border-border/80",
            )}
          >
            <SlidersHorizontal className="size-4" />
            {activeCount ? (
              <span className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">
                {activeCount}
              </span>
            ) : null}
          </button>
        ) : null}
        {primary}
      </div>
      {quick ? (
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none [&>*]:shrink-0">{quick}</div>
      ) : null}
    </div>
  ) : (
    <div className="flex flex-wrap items-center justify-between gap-2 2xl:flex-nowrap">
      {searchBox}
      <div className="flex min-w-0 flex-wrap items-center gap-2 2xl:shrink-0">
        {quick}
        {filters}
        {secondary}
        {primary}
      </div>
    </div>
  );

  return (
    <div className={cn("min-w-0 [&_button]:touch-manipulation", className)}>
      {onSubmit ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          {body}
        </form>
      ) : (
        body
      )}

      {mobile && hasSheet ? (
        <Modal placement="right" open={sheetOpen} title={filterTitle} description="Refine the list. Changes update results immediately." onClose={() => setSheetOpen(false)}>
          <div className="flex flex-col gap-3 [&>div]:w-full [&_select]:h-11 [&_select]:min-w-0 [&_select]:w-full [&_select]:text-sm">
            {filters}
            {secondary ? <div className="flex flex-wrap gap-2 pt-1">{secondary}</div> : null}
          </div>
          <div className="sticky bottom-0 mt-6 flex gap-2 border-t border-border bg-card py-4">
            {onReset && activeCount > 0 ? (
              <Button
                type="button"
                variant="outline"
                className="h-10 flex-1"
                onClick={() => {
                  onReset();
                }}
              >
                Reset
              </Button>
            ) : null}
            <Button type="button" className="h-10 flex-1" onClick={() => setSheetOpen(false)}>
              Show results
            </Button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
