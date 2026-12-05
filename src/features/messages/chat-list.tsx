"use client";

import { SearchInput } from "@/components/ui/search-input";
import { cn } from "@/lib/utils";
import { AlertCircle, Check, CheckCheck } from "lucide-react";
import { TRIAGE_LABEL, initials, isInbound, type Chat } from "./chats";
import { plainPreview } from "./whatsapp-text";

export type ChatFilter = "all" | "urgent" | "needs" | "failed";

export function ChatList({
  chats,
  selected,
  onSelect,
  search,
  onSearch,
  filter,
  onFilter,
  counts,
  when,
  action,
}: {
  chats: Chat[];
  selected: string | null;
  onSelect: (key: string) => void;
  search: string;
  onSearch: (value: string) => void;
  filter: ChatFilter;
  onFilter: (value: ChatFilter) => void;
  counts: Record<ChatFilter, number>;
  when: (iso: string) => string;
  action?: React.ReactNode;
}) {
  const pills: Array<{ key: ChatFilter; label: string }> = [
    { key: "all", label: "All" },
    // Only when the AI add-on has marked something urgent.
    ...(counts.urgent > 0 || filter === "urgent" ? [{ key: "urgent" as const, label: "Urgent" }] : []),
    { key: "needs", label: "Needs reply" },
    { key: "failed", label: "Not delivered" },
  ];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-2.5 border-b border-border px-3 pt-3 pb-2.5">
        <div className="flex items-center gap-2">
          <SearchInput value={search} onChange={onSearch} placeholder="Name, number or message" />
          {action}
        </div>
        <div className="flex gap-1.5 overflow-x-auto">
          {pills.map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => onFilter(pill.key)}
              aria-pressed={filter === pill.key}
              className={cn(
                "inline-flex h-8 shrink-0 items-center rounded-full px-3 text-[12.5px] font-medium transition-colors",
                filter === pill.key ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {pill.label}
              {counts[pill.key] > 0 ? <span className="ml-1 tabular-nums opacity-80">{counts[pill.key]}</span> : null}
            </button>
          ))}
        </div>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {chats.length === 0 ? (
          <li className="px-6 py-16 text-center text-sm text-muted-foreground">
            {search || filter !== "all" ? "No chats match." : "No WhatsApp messages yet. Bookings, reminders and patient replies show here."}
          </li>
        ) : (
          chats.map((chat) => {
            const inbound = isInbound(chat.last);
            return (
              <li key={chat.key}>
                <button
                  type="button"
                  onClick={() => onSelect(chat.key)}
                  className={cn(
                    "flex w-full items-center gap-3 border-b border-border/60 px-3 py-2.5 text-left transition-colors hover:bg-muted/60",
                    selected === chat.key && "bg-primary/[0.07] hover:bg-primary/[0.09]",
                  )}
                >
                  <Avatar name={chat.name} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[14.5px] font-semibold">{chat.name}</span>
                      <span className={cn("shrink-0 text-[11px] tabular-nums", chat.needsReply ? "font-semibold text-primary" : "text-muted-foreground")}>
                        {when(chat.last.createdAt)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5">
                      {!inbound ? <PreviewTick status={chat.last.status} /> : null}
                      {chat.label ? (
                        <span className={cn("shrink-0 rounded px-1 py-px text-[10px] font-semibold", chat.label.urgent ? "bg-destructive/12 text-destructive" : "bg-primary/10 text-primary")}>
                          {TRIAGE_LABEL[chat.label.category] ?? chat.label.category}
                        </span>
                      ) : null}
                      <span className="truncate text-[12.5px] text-muted-foreground">{chat.label?.summary || plainPreview(chat.last.text) || "Message"}</span>
                      <span className="ml-auto flex shrink-0 items-center gap-1">
                        {chat.failed > 0 && chat.last.status !== "failed" ? <AlertCircle className="size-3.5 text-destructive" aria-label={`${chat.failed} not delivered`} /> : null}
                        {chat.needsReply ? (
                          <span className="rounded-full bg-primary px-1.5 py-px text-[10px] font-bold text-primary-foreground">Reply</span>
                        ) : null}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}

export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "sm" }) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary/25 to-primary/10 font-semibold text-primary",
        size === "md" ? "size-11 text-sm" : "size-9 text-xs",
      )}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

function PreviewTick({ status }: { status: string }) {
  if (status === "read") return <CheckCheck className="size-3.5 shrink-0 text-sky-500" />;
  if (status === "delivered") return <CheckCheck className="size-3.5 shrink-0 text-muted-foreground" />;
  if (status === "failed") return <AlertCircle className="size-3.5 shrink-0 text-destructive" />;
  return <Check className="size-3.5 shrink-0 text-muted-foreground" />;
}
