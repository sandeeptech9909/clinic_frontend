"use client";

import { ApiError } from "@/api/client";
import { replyInChat, revealChatPhone } from "@/api/messages/messages.api";
import { cn } from "@/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, Copy, Eye, Info, Lock, Phone, SendHorizontal } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { Avatar } from "./chat-list";
import type { Chat } from "./chats";
import { MessageBubble } from "./message-bubble";

export function ChatThread({
  chat,
  onBack,
  dayLabel,
  timeLabel,
  onSent,
}: {
  chat: Chat;
  onBack: () => void;
  dayLabel: (iso: string) => string;
  timeLabel: (iso: string) => string;
  onSent: () => Promise<void> | void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [fullPhone, setFullPhone] = useState<{ key: string; phone: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const shownPhone = fullPhone?.key === chat.key ? fullPhone.phone : null;
  const reveal = useMutation({
    mutationFn: () => revealChatPhone(chat.thread ?? ""),
    onSuccess: (result) => setFullPhone({ key: chat.key, phone: result.phone }),
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "The number could not be shown."),
  });
  const send = useMutation({
    mutationFn: () => replyInChat(chat.thread ?? "", draft.trim()),
    onSuccess: async () => {
      setDraft("");
      setError("");
      await onSent();
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "The reply could not be sent. Please try again."),
  });

  // Open at the newest message, and follow new ones as they arrive.
  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [chat.key, chat.messages.length]);

  const days = chat.messages.map((message) => dayLabel(message.createdAt));
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-3 py-2.5">
        <button
          type="button"
          onClick={onBack}
          className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted lg:hidden"
          aria-label="Back to chats"
        >
          <ArrowLeft className="size-4" />
        </button>
        <Avatar name={chat.name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-semibold">{chat.name}</p>
          <p className="truncate text-[12px] text-muted-foreground">
            <span className={cn("tabular-nums", shownPhone && "font-semibold text-foreground")}>{formatPhone(shownPhone ?? chat.phone)}</span>
            {chat.tokenNo != null ? ` · Queue no. ${chat.tokenNo}` : ""}
          </p>
        </div>
        {chat.thread ? (
          shownPhone ? (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(shownPhone).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  });
                }}
                className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                aria-label={copied ? "Number copied" : "Copy number"}
                title={copied ? "Copied" : "Copy number"}
              >
                <Copy className={cn("size-4", copied && "text-success")} />
              </button>
              <a
                href={`tel:${shownPhone}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <Phone className="size-3.5" />
                Call
              </a>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => reveal.mutate()}
              disabled={reveal.isPending}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 text-xs font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground sm:px-3"
              title="Shows the full number. Each view is recorded in the audit log."
              aria-label="Show number"
            >
              <Eye className="size-3.5" />
              <span className="hidden sm:inline">Show number</span>
            </button>
          )
        ) : null}
      </header>

      <div
        ref={scroller}
        className="chat-wallpaper min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 py-4 sm:px-6"
        aria-live="polite"
      >
        {chat.messages.map((message, index) => {
          const day = days[index] ?? "";
          const showDay = index === 0 || day !== days[index - 1];
          return (
            <Fragment key={message.id}>
              {showDay ? (
                <div className="flex justify-center py-1.5">
                  <span className="rounded-lg bg-card/95 px-2.5 py-1 text-[11px] font-medium text-muted-foreground shadow-[0_1px_0.5px_rgb(0_0_0/0.13)] backdrop-blur">
                    {day}
                  </span>
                </div>
              ) : null}
              <MessageBubble message={message} time={timeLabel(message.createdAt)} />
            </Fragment>
          );
        })}
      </div>

      <footer className="shrink-0 border-t border-border bg-card px-3 py-2.5">
        {chat.canReply ? (
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.trim()) send.mutate();
            }}
          >
            <label className="flex-1">
              <span className="sr-only">Reply to {chat.name}</span>
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    if (draft.trim() && !send.isPending) send.mutate();
                  }
                }}
                rows={1}
                maxLength={1000}
                placeholder="Type a reply"
                className="max-h-32 min-h-10 w-full resize-none rounded-3xl border border-border bg-muted/60 px-4 py-2.5 text-sm outline-none focus:border-primary/40 focus:bg-card"
              />
            </label>
            <button
              type="submit"
              disabled={!draft.trim() || send.isPending}
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-opacity",
                (!draft.trim() || send.isPending) && "opacity-50",
              )}
              aria-label="Send reply"
            >
              <SendHorizontal className="size-4" />
            </button>
          </form>
        ) : (
          <p className="flex items-start gap-2 rounded-xl bg-muted/70 px-3 py-2 text-xs text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            <span>
              <span className="font-semibold text-foreground">Reply is closed.</span> WhatsApp allows typing only within 24
              hours of the patient&apos;s last message. Call them instead.
            </span>
          </p>
        )}
        {error ? (
          <p className="mt-1.5 flex items-start gap-1.5 text-xs text-destructive">
            <Info className="mt-px size-3.5 shrink-0" />
            {error}
          </p>
        ) : null}
      </footer>
    </div>
  );
}

/** "+919909228051" → "+91 99092 28051"; a masked number is shown as it is. */
function formatPhone(phone: string | null) {
  if (!phone) return "";
  const match = phone.match(/^\+91(\d{5})(\d{5})$/);
  return match ? `+91 ${match[1]} ${match[2]}` : phone;
}
