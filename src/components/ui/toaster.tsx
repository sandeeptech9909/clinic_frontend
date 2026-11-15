"use client";

import { cn } from "@/lib/utils";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";

type Tone = "error" | "success";
type Toast = { id: number; tone: Tone; message: string };

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function dismiss(id: number) {
  toasts = toasts.filter((item) => item.id !== id);
  emit();
}

function push(tone: Tone, message: string) {
  const text = message.trim();
  if (!text) return;
  // The same message again only moves to the top; never a stack of copies.
  toasts = [...toasts.filter((item) => item.message !== text), { id: nextId++, tone, message: text }].slice(-3);
  const id = nextId - 1;
  emit();
  window.setTimeout(() => dismiss(id), tone === "error" ? 6000 : 3500);
}

/** App-wide notices: errors and confirmations float at the top, then go away on their own. */
export const toast = {
  error: (message: string) => push("error", message),
  success: (message: string) => push("success", message),
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function Toaster() {
  const items = useSyncExternalStore(subscribe, () => toasts, () => toasts);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[120] flex flex-col items-center gap-2 px-3" aria-live="assertive">
      {items.map((item) => (
        <div
          key={item.id}
          role={item.tone === "error" ? "alert" : "status"}
          className={cn(
            "pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-xl border bg-card px-3.5 py-3 text-sm font-medium shadow-xl animate-in fade-in slide-in-from-top-2",
            item.tone === "error" ? "border-destructive/30 text-destructive" : "border-success/30 text-success",
          )}
        >
          {item.tone === "error" ? <AlertCircle className="mt-px size-4 shrink-0" /> : <CheckCircle2 className="mt-px size-4 shrink-0" />}
          <span className="min-w-0 flex-1 text-foreground">{item.message}</span>
          <button type="button" onClick={() => dismiss(item.id)} className="grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:bg-muted" aria-label="Dismiss">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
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
