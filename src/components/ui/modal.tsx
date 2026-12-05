"use client";

import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

const emptySubscribe = () => () => {};

const sizeClass = {
  md: "max-w-lg",
  lg: "max-w-3xl",
  xl: "max-w-5xl",
  "2xl": "max-w-7xl",
} as const;

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  size = "md",
  scrollable = true,
  dismissible = true,
  placement = "center",
}: {
  placement?: "center" | "right";
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  /** Pinned under the scroll area so primary actions stay visible. */
  footer?: ReactNode;
  size?: keyof typeof sizeClass;
  scrollable?: boolean;
  /** When false, backdrop click / Escape / X cannot close the dialog. */
  dismissible?: boolean;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== panelRef.current) return;
      // A field inside that used Escape itself (closing its suggestion list) keeps the dialog open.
      if (event.key === "Escape" && dismissible && !event.defaultPrevented) {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key === "Tab") {
        const controls = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []).filter(el => el.getClientRects().length > 0 && el.tabIndex >= 0);
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (!first) { event.preventDefault(); panelRef.current?.focus(); return; }
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panelRef.current)) {
          event.preventDefault(); first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);

    const scrollers = Array.from(document.querySelectorAll<HTMLElement>("[data-app-scroll]"));
    const previousOverflow = scrollers.map((el) => el.style.overflow);
    const previousBody = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    for (const el of scrollers) el.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousBody;
      scrollers.forEach((el, index) => {
        el.style.overflow = previousOverflow[index] ?? "";
      });
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, dismissible]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-100 flex items-end justify-center p-0 sm:items-center",
        placement === "right" ? "items-stretch justify-end sm:items-stretch" : size === "2xl" || size === "xl" ? "sm:px-4 sm:py-5" : "sm:p-6",
      )}
    >
      <button
        type="button"
        className="absolute inset-0 bg-foreground/50 backdrop-blur-[3px]"
        aria-label={dismissible ? "Close" : "Dialog backdrop"}
        onClick={dismissible ? onClose : undefined}
        disabled={!dismissible}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          "animate-rise relative z-10 flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-xl border border-border bg-card font-sans shadow-2xl outline-none sm:max-h-[min(90dvh,52rem)] sm:rounded-xl [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-ring",
          // A side sheet sits flush on the screen edge: square corners. "xl" and up open wide for reading (history).
          placement === "right"
            ? cn("h-dvh max-h-dvh rounded-none border-y-0 border-r-0 sm:max-h-dvh sm:rounded-none", size === "xl" || size === "2xl" ? "w-[min(100vw,64rem)]" : "w-[min(92vw,400px)]")
            : sizeClass[size],
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/70 p-[18px] sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="font-sans text-lg font-semibold leading-snug tracking-tight sm:text-[19px]">
              {title}
            </h2>
            {description ? <p id={descriptionId} className="mt-0.5 wrap-anywhere text-sm leading-5 text-muted-foreground">{description}</p> : null}
          </div>
          {dismissible ? (
            <button
              type="button"
              className="grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
              aria-label="Close dialog"
              onClick={onClose}
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>
        <div
          className={cn(
            "min-h-0 min-w-0 flex-1 overflow-x-hidden px-[18px] pt-4 sm:px-6 sm:pt-4 sm:[scrollbar-gutter:stable] [&>*]:min-w-0 [&_input]:min-w-0 [&_input]:max-w-full [&_select]:min-w-0 [&_select]:max-w-full [&_textarea]:min-w-0 [&_textarea]:max-w-full max-sm:[&_input:not([type=checkbox]):not([type=radio]):not([type=range])]:min-h-[42px] max-sm:[&_input:not([type=checkbox]):not([type=radio]):not([type=range])]:text-base max-sm:[&_select]:min-h-[42px] max-sm:[&_select]:text-base max-sm:[&_textarea]:text-base",
            footer
              ? "pb-3 sm:pb-3"
              : "pb-[max(20px,env(safe-area-inset-bottom))] sm:pb-4",
            scrollable ? "overflow-y-auto overscroll-contain" : "overflow-hidden",
          )}
        >
          {children}
        </div>
        {footer ? (
          <div className="shrink-0 border-t border-border/70 bg-card px-[18px] pt-3 pb-[max(16px,env(safe-area-inset-bottom))] sm:px-6 sm:pt-3.5 sm:pb-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
