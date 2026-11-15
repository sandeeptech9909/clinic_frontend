"use client";

import { AlertCircle, CheckCircle2, Info, Loader2, TriangleAlert } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Toaster as SonnerToaster, toast as sonner } from "sonner";
import { reportProblem } from "@/lib/report-problem";
import { userMessage } from "@/lib/user-message";

type Options = { description?: string; id?: string | number; duration?: number };

/**
 * App-wide notices on Sonner: errors, confirmations, and progress, in one place and one style.
 * The same message shown twice replaces itself instead of stacking.
 */
export const toast = {
  /**
   * Accepts a message or the error itself. Technical text (a crash, a raw server reply) is never
   * shown: the person sees a plain sentence and the original goes to the developers' inbox.
   */
  error: (problem: unknown, options?: Options) => {
    const { text, technical } = userMessage(problem);
    if (technical) reportProblem({ kind: "hidden-message", message: technical });
    if (!text.trim()) return;
    return sonner.error(text, { id: options?.id ?? text, duration: 6_000, ...options });
  },
  success: (message: string, options?: Options) => message.trim() && sonner.success(message, { id: options?.id ?? message, ...options }),
  info: (message: string, options?: Options) => message.trim() && sonner.info(message, { id: options?.id ?? message, ...options }),
  warning: (message: string, options?: Options) => message.trim() && sonner.warning(message, { id: options?.id ?? message, ...options }),
  /** Shows "working…", then the result, on one toast. */
  promise: <T,>(work: Promise<T>, messages: { loading: string; success: string | ((value: T) => string); error?: string | ((error: unknown) => string) }) =>
    sonner.promise(work, {
      loading: messages.loading,
      success: messages.success,
      error: messages.error ?? ((error: unknown) => (error instanceof Error ? error.message : "Something went wrong")),
    }),
  dismiss: (id?: string | number) => sonner.dismiss(id),
};

export function Toaster() {
  return (
    <SonnerToaster
      position="top-center"
      closeButton
      visibleToasts={3}
      gap={8}
      offset={12}
      mobileOffset={8}
      icons={{
        success: <CheckCircle2 className="size-4 text-success" />,
        error: <AlertCircle className="size-4 text-destructive" />,
        warning: <TriangleAlert className="size-4 text-warning" />,
        info: <Info className="size-4 text-primary" />,
        loading: <Loader2 className="size-4 animate-spin text-primary" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group pointer-events-auto flex w-[min(420px,calc(100vw-16px))] items-start gap-2.5 rounded-xl border border-border bg-card px-3.5 py-3 text-sm text-foreground shadow-xl",
          title: "font-medium leading-snug",
          description: "mt-0.5 text-xs text-muted-foreground",
          icon: "mt-px shrink-0",
          error: "border-destructive/30",
          success: "border-success/30",
          warning: "border-warning/30",
          info: "border-primary/25",
          closeButton:
            "!static order-last ml-auto !translate-x-0 !translate-y-0 grid size-6 shrink-0 place-items-center rounded-md !border-0 !bg-transparent text-muted-foreground hover:!bg-muted",
          actionButton: "rounded-md bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground",
        },
      }}
    />
  );
}

function textOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return "";
}

/** An error to show the person: raised as a toast each time the message changes. */
export function ErrorToast({ children }: { children: ReactNode }) {
  const message = textOf(children);
  useEffect(() => {
    if (message) toast.error(message);
  }, [message]);
  return null;
}
