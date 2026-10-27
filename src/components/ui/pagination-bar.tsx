"use client";

import { useIsMobile } from "@/lib/use-is-mobile";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";

type PaginationBarProps = {
  noun: string;
  total: number;
  startIndex: number;
  endIndex: number;
  currentPage: number;
  totalPages: number;
  pageNumbers: number[];
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
};

const arrowClass =
  "grid size-10 place-items-center rounded-lg border border-border/80 bg-card text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-35 sm:size-8";

export function PaginationBar({
  noun,
  total,
  startIndex,
  endIndex,
  currentPage,
  totalPages,
  pageNumbers,
  pageSize,
  onPage,
  onPageSize,
}: PaginationBarProps) {
  const mobile = useIsMobile();
  const from = total > 0 ? startIndex + 1 : 0;
  const name = total === 1 && noun.endsWith("s") ? noun.slice(0, -1) : noun;
  const wholeList = from <= 1 && endIndex >= total;
  const onePage = totalPages <= 1;
  const summary = (
    <p className="min-w-0 truncate text-xs text-muted-foreground">
      {wholeList ? (
        <>
          Showing <strong className="font-semibold tabular-nums text-foreground">{total}</strong> of{" "}
          <strong className="font-semibold tabular-nums text-foreground">{total}</strong> {name}
        </>
      ) : (
        <>
          Showing <strong className="font-semibold tabular-nums text-foreground">{from}–{endIndex}</strong> of{" "}
          <strong className="font-semibold tabular-nums text-foreground">{total}</strong> {noun}
        </>
      )}
    </p>
  );

  if (total === 0) return null;

  if (onePage) {
    return (
      <div className="flex h-11 shrink-0 items-center border-t border-border/60 bg-muted/15 px-4">
        {summary}
      </div>
    );
  }

  if (mobile) {
    return (
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border/60 bg-muted/15 px-3 py-2 text-[11px]">
        {summary}
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={arrowClass}
            disabled={currentPage <= 1}
            onClick={() => onPage(Math.max(1, currentPage - 1))}
            aria-label="Previous page"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-12 text-center font-semibold tabular-nums text-foreground">
            {currentPage} / {Math.max(1, totalPages)}
          </span>
          <button
            type="button"
            className={arrowClass}
            disabled={currentPage >= totalPages}
            onClick={() => onPage(Math.min(totalPages, currentPage + 1))}
            aria-label="Next page"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex shrink-0 flex-col items-center justify-between gap-2.5 border-t border-border/60 bg-muted/15 px-4 py-2.5 text-xs sm:flex-row">
      {summary}

      <div className="flex items-center gap-2">
        <span className="text-[11px] text-muted-foreground">Rows per page:</span>
        <select
          value={pageSize}
          onChange={(event) => onPageSize(Number(event.target.value))}
          className="h-7 cursor-pointer rounded-lg border border-border/80 bg-card px-2 text-xs font-semibold text-foreground focus:outline-none"
          aria-label="Rows per page"
        >
          <option value={10}>10</option>
          <option value={20}>20</option>
          <option value={50}>50</option>
        </select>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          className={arrowClass}
          disabled={currentPage <= 1}
          onClick={() => onPage(Math.max(1, currentPage - 1))}
          aria-label="Previous page"
        >
          <ChevronLeft className="size-3.5" />
        </button>
        {pageNumbers.map((page) => (
          <button
            key={page}
            type="button"
            onClick={() => onPage(page)}
            className={cn(
              "size-7 rounded-lg text-xs font-bold transition-all",
              page === currentPage
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "border border-border/80 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {page}
          </button>
        ))}
        <button
          type="button"
          className={arrowClass}
          disabled={currentPage >= totalPages}
          onClick={() => onPage(Math.min(totalPages, currentPage + 1))}
          aria-label="Next page"
        >
          <ChevronRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
