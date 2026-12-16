"use client";

import { ApiError } from "@/api/client";
import { replyInChat, revealChatPhone } from "@/api/messages/messages.api";
import { cn } from "@/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { Zap, Clock3, ArrowLeft, Copy, Eye, Info, Lock, Phone, SendHorizontal } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { Avatar } from "./chat-list";
import { isInbound, type Chat } from "./chats";
import { MessageBubble } from "./message-bubble";

export function ChatThread({
  chat,
  now,
  unreadCount,
  onBack,
  dayLabel,
  timeLabel,
  onSent,
}: {
  chat: Chat;
  now: number;
  unreadCount: number;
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
    if (!element) return;
    element.scrollTop = element.scrollHeight;
    let follow = true;
    const onScroll = () => { follow = element.scrollHeight - element.clientHeight - element.scrollTop < 64; };
    const observer = new ResizeObserver(() => { if (follow) element.scrollTop = element.scrollHeight; });
    observer.observe(element);
    element.addEventListener("scroll", onScroll);
    return () => { observer.disconnect(); element.removeEventListener("scroll", onScroll); };
  }, [chat.key, chat.messages.length]);

  const lastIn = [...chat.messages].reverse().find(isInbound);
  const minutes = lastIn ? Math.max(0, Math.ceil((Date.parse(lastIn.createdAt) + 86400000 - now) / 60000)) : 0;
  const firstUnread = unreadCount ? chat.messages.filter(isInbound).at(-unreadCount)?.id : null;
  const days = chat.messages.map((message) => dayLabel(message.createdAt));
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-center gap-2 bg-card px-3 pt-3 pb-1">
        <button
          type="button"
          onClick={onBack}
          className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted md:hidden"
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
      <div className="flex flex-wrap items-center gap-1.5 bg-card px-3 py-2 text-[11px] font-semibold">
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-primary"><Clock3 className="size-3"/>{chat.canReply ? `Reply window · ${Math.floor(minutes/60)}h ${minutes%60}m left` : "Reply window closed"}</span>
        {chat.needsReply && <span className="rounded-full bg-violet-100 px-2 py-1 text-violet-800">Needs reply</span>}
        {chat.urgent && <span className="rounded-full bg-destructive/10 px-2 py-1 text-destructive">Urgent</span>}
      </div>

      <div
        ref={scroller}
        className="chat-wallpaper flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-4 sm:px-6"
        aria-live="polite"
      >
        <div className="mt-auto shrink-0 space-y-2">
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
              {message.id === firstUnread && <div className="flex items-center gap-2 py-2 text-[10px] font-bold uppercase tracking-wide text-primary">
                <span className="h-px flex-1 bg-primary/20" />
                <span className="rounded-full bg-card/90 px-3 py-1">{unreadCount} unread {unreadCount===1?"message":"messages"}</span>
                <span className="h-px flex-1 bg-primary/20" />
              </div>}
              <MessageBubble message={message} time={timeLabel(message.createdAt)} />
            </Fragment>
          );
        })}
        </div>
      </div>

      {chat.canReply && <div className="flex shrink-0 gap-1.5 overflow-x-auto border-t border-border bg-card px-3 pt-2">
        {[["Acknowledge","Thanks for your message. Let me check that for you."],["Booking","Which day would you like to visit?"],["Visit details","Could you share your booking date and token number?"],["Call back","When would be a good time for us to call?"]].map(([title,body])=>(
          <button type="button" key={title} disabled={send.isPending} className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-muted/50 px-3 py-2 text-xs font-medium hover:bg-primary/10" onClick={()=>setDraft(current=>[current.trim(),body].filter(Boolean).join(" ").slice(0,1000))}><Zap className="size-3 text-amber-600"/>{title}</button>
        ))}
      </div>}
      <footer className="shrink-0 bg-card px-3 py-2.5">
        {chat.canReply ? (
          <form
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (draft.trim()) send.mutate();
            }}
          >
            <label className="min-w-0 flex-1">
              <span className="sr-only">Reply to {chat.name}</span>
              <textarea
                disabled={send.isPending}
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
                placeholder={`Message ${chat.name.split(" ")[0]}…`}
                className="field-sizing-content max-h-32 min-h-10 w-full resize-none rounded-3xl border border-border bg-muted/60 px-4 py-2.5 text-sm outline-none focus:border-primary/40 focus:bg-card"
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
