"use client";

import { SearchInput } from "@/components/ui/search-input";
import { cn } from "@/lib/utils";
import { AlertCircle, Check, CheckCheck } from "lucide-react";
import { TRIAGE_LABEL, initials, isInbound, type Chat } from "./chats";
import { plainPreview } from "./whatsapp-text";

export type ChatFilter = "all" | "unread" | "open" | "closed" | "urgent" | "needs" | "failed";

export function ChatList({
  chats,
  unread,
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
  unread: Map<string,number>;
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
    { key: "unread", label: "Unread" },
    { key: "open", label: "Can reply" },
    { key: "closed", label: "Closed" },
    ...(counts.failed ? [{key:"failed" as const,label:"Not delivered"}] : []),
  ];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-2.5 border-b border-border px-3 pt-3 pb-2.5">
        <div className="flex items-center gap-2">
          <SearchInput value={search} onChange={onSearch} placeholder="Search chats" />
          {action}
        </div>
        <div className="flex flex-wrap gap-0.5 rounded-2xl bg-muted/70 p-1">
          {pills.map((pill) => (
            <button
              key={pill.key}
              type="button"
              onClick={() => onFilter(pill.key)}
              aria-pressed={filter === pill.key}
              className={cn(
                "inline-flex h-8 grow items-center justify-center rounded-full px-1 text-[11px] font-medium transition-colors",
                filter === pill.key ? "bg-card text-foreground shadow-sm" : "bg-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {pill.label}
              {counts[pill.key] > 0 ? <span className="ml-1 tabular-nums opacity-80">{counts[pill.key]}</span> : null}
            </button>
          ))}
        </div>
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-1.5">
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
                  aria-pressed={selected===chat.key}
                  onClick={() => onSelect(chat.key)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl border-l-[3px] border-transparent px-2 py-3 text-left transition-colors hover:bg-muted/60",
                    selected === chat.key && "border-primary bg-primary/10 hover:bg-primary/15",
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
                      <span className="truncate text-[12.5px] text-muted-foreground">{chat.label?.summary || plainPreview(chat.last.text) || "Message"}</span>
                      <span className="ml-auto flex shrink-0 items-center gap-1">
                        {chat.failed > 0 && chat.last.status !== "failed" ? <AlertCircle className="size-3.5 text-destructive" aria-label={`${chat.failed} not delivered`} /> : null}
                        {unread.get(chat.key) ? (
                          <span className="rounded-full bg-primary px-1.5 py-px text-[10px] font-bold text-primary-foreground">{unread.get(chat.key)}</span>
                        ) : null}
                      </span>
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] font-semibold">
                      {chat.label ? (
                        <span className={cn("shrink-0 rounded px-1 py-px text-[10px] font-semibold", chat.label.urgent ? "bg-destructive/12 text-destructive" : "bg-primary/10 text-primary")}>
                          {TRIAGE_LABEL[chat.label.category] ?? chat.label.category}
                        </span>
                      ) : null}
                      {!chat.label && chat.needsReply && <span className="rounded-md bg-violet-100 px-1.5 py-0.5 text-violet-800">Needs reply</span>}
                      {chat.tokenNo != null && <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-primary">Booking #{chat.tokenNo}</span>}
                      {!chat.canReply && <span className="rounded-md bg-muted px-1.5 py-0.5 text-muted-foreground">Reply closed</span>}
                      {chat.name === "New number" && <span className="text-muted-foreground">{chat.phone}</span>}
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
        "grid shrink-0 place-items-center rounded-full font-semibold dark:bg-primary/20 dark:text-primary",
        ["bg-[#daf1e9] text-[#15594e]", "bg-[#f8e9d6] text-[#82471b]", "bg-[#e0eafa] text-[#304e7b]", "bg-[#eee6fb] text-[#654497]"][(name.charCodeAt(0) || 0)%4],
        size === "md" ? "size-10 text-sm" : "size-9 text-xs",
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
