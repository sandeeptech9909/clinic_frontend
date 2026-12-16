"use client";

import type { ChatMessage } from "@/api/messages/messages.api";
import { cn } from "@/lib/utils";
import { AlertCircle, Bot, Check, CheckCheck, Clock, CornerUpLeft, List, Sparkles, UserRound } from "lucide-react";
import { useState } from "react";
import { TRIAGE_LABEL, authorLabel, isInbound } from "./chats";
import { WhatsAppText } from "./whatsapp-text";

/** One message, drawn like WhatsApp: patient on the left, the clinic on the right. */
export function MessageBubble({ message, time }: { message: ChatMessage; time: string }) {
  const inbound = isInbound(message);
  const failed = message.status === "failed";
  return (
    <div className={cn("flex w-full", inbound ? "justify-start" : "justify-end")}>
      <div className={cn("flex max-w-[88%] flex-col sm:max-w-[72%] lg:max-w-[min(85%,520px)]", inbound ? "items-start" : "items-end")}>
        <div
          className={cn(
            "relative min-w-0 max-w-full wrap-anywhere rounded-2xl px-3 pt-2 pb-1.5 text-[13.5px] leading-relaxed shadow-[0_1px_0.5px_rgb(0_0_0/0.13)]",
            inbound
              ? "rounded-tl-sm bg-card text-foreground"
              : "rounded-tr-sm bg-[oklch(0.93_0.05_178)] text-[oklch(0.25_0.03_190)] dark:bg-[oklch(0.34_0.06_186)] dark:text-[oklch(0.96_0.01_180)]",
            failed && "ring-1 ring-destructive/50",
          )}
        >
          {!inbound ? <AuthorTag message={message} /> : null}
          {inbound && message.triage ? (
            <p className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className={cn("rounded px-1 py-px font-semibold", message.triage.urgent ? "bg-destructive/12 text-destructive" : "bg-primary/10 text-primary")}>
                {TRIAGE_LABEL[message.triage.category] ?? message.triage.category}
              </span>
              {message.triage.summary ? <span className="text-muted-foreground">{message.triage.summary}</span> : null}
            </p>
          ) : null}
          <div className="break-words whitespace-normal">
            {message.text ? <WhatsAppText text={message.text} /> : <span className="italic opacity-70">Message text not kept</span>}
          </div>
          <div className={cn("mt-0.5 flex items-center justify-end gap-1 text-[10.5px] tabular-nums", inbound ? "text-muted-foreground" : "opacity-70")}>
            {message.tokenNo != null && !inbound ? <span>No. {message.tokenNo} ·</span> : null}
            <span>{time}</span>
            {!inbound ? <Ticks status={message.status} /> : null}
          </div>
          {message.buttons.length > 0 ? <Buttons labels={message.buttons} /> : null}
        </div>
        {failed ? (
          <p className="mt-1 flex items-start gap-1 px-1 text-[11px] text-destructive">
            <AlertCircle className="mt-px size-3 shrink-0" />
            <span>
              Not delivered{message.error ? `: ${message.error}` : ""}
              {message.attempts > 1 ? ` (${message.attempts} tries)` : ""}
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}

function AuthorTag({ message }: { message: ChatMessage }) {
  const Icon = message.author === "desk" ? UserRound : message.author === "bot" ? Bot : Sparkles;
  return (
    <p
      className={cn(
        "mb-0.5 flex items-center gap-1 text-[11px] font-semibold",
        message.author === "desk" ? "text-[oklch(0.45_0.12_250)] dark:text-sky-300" : "text-primary dark:text-[oklch(0.85_0.1_180)]",
      )}
    >
      <Icon className="size-3" />
      {authorLabel(message)}
    </p>
  );
}

/** WhatsApp's ticks: clock while queued, one tick sent, two delivered, blue two read. */
function Ticks({ status }: { status: string }) {
  if (status === "read") return <CheckCheck className="size-3.5 text-sky-500" aria-label="Read" />;
  if (status === "delivered") return <CheckCheck className="size-3.5" aria-label="Delivered" />;
  if (status === "sent") return <Check className="size-3.5" aria-label="Sent" />;
  if (status === "failed") return <AlertCircle className="size-3.5 text-destructive" aria-label="Failed" />;
  return <Clock className="size-3" aria-label="Waiting to send" />;
}

/** Up to three buttons sit under the message; more open as a list, as on the patient's phone. */
function Buttons({ labels }: { labels: string[] }) {
  const [open, setOpen] = useState(false);
  if (labels.length > 3) {
    return (
      <div className="-mx-3 mt-1.5 border-t border-black/10 dark:border-white/10">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="flex w-full items-center justify-center gap-1.5 py-2 text-[13px] font-medium text-sky-700 hover:bg-black/[0.03] dark:text-sky-300 dark:hover:bg-white/5"
        >
          <List className="size-3.5" />
          {open ? "Hide choices" : `${labels.length} choices`}
        </button>
        {open ? (
          <ul className="border-t border-black/10 px-3 py-1.5 text-[12.5px] dark:border-white/10">
            {labels.map((label) => (
              <li key={label} className="py-1">
                {label}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }
  return (
    <div className="-mx-3 mt-1.5">
      {labels.map((label) => (
        <div
          key={label}
          className="flex items-center justify-center gap-1.5 border-t border-black/10 py-2 text-[13px] font-medium text-sky-700 dark:border-white/10 dark:text-sky-300"
        >
          <CornerUpLeft className="size-3.5" />
          {label}
        </div>
      ))}
    </div>
  );
}
