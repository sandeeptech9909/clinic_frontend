"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { inboxQuery, markInboxRead, markInboxReadAll, type InboxItem, type InboxType } from "@/api/inbox/inbox.api";
import { Page } from "@/components/shell/page";
import { Skeleton } from "@/components/ui/skeleton";
import { formatClinicLiveDate, formatClinicLiveTime, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, ArrowUpRight, Bell, CalendarCheck, Check, CheckCheck, Crown, Inbox, LifeBuoy, MessageCircleWarning, Plane, Search, UserCheck } from "lucide-react";
import { Segmented } from "@/components/ui/panel-kit";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";

type Filter = "all" | "unread";

const typeLabel: Record<InboxType, string> = {
  booking: "Booking",
  arrival: "Arrival",
  whatsapp_failed: "WhatsApp",
  support: "Support",
  plan: "Plan",
  leave: "Leave",
  system: "System",
};


export function InboxScreen() {
  const session = useQuery(sessionQuery);
  const queryClient = useQueryClient();
  const router = useRouter();
  const clinic = session.data?.clinic;
  const allowed = clinic?.allowStaffInbox === true;
  const inbox = useQuery({ ...inboxQuery, enabled: allowed, staleTime: 5 * 60_000 });
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat: "DD/MM/YYYY" = clinic?.dateFormat || "DD/MM/YYYY";
  const role = session.data?.role;
  const canUpgrade = role === "owner";

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [channelKey, setChannelKey] = useState("all");
  // Phone: the list first, the thread after a tap (with a back button).
  const [openThread, setOpenThread] = useState(false);
  const threadBox = useRef<HTMLDivElement>(null);

  const markOne = useMutation({
    mutationFn: (id: string) => markInboxRead(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: inboxQuery.queryKey });
    },
  });

  const markAll = useMutation({
    mutationFn: () => markInboxReadAll(),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: inboxQuery.queryKey });
    },
  });

  const list = useMemo(() => inbox.data?.items ?? [], [inbox.data?.items]);
  const unreadCount = inbox.data?.unreadCount ?? list.filter((item) => !item.readAt).length;

  if (!allowed) {
    return (
      <Page className="h-full max-h-full min-h-0 overflow-hidden">
        <h1 className="sr-only">Clinic inbox</h1>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-2xl border border-border/80 bg-card px-6 py-16 text-center shadow-card">
          <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Bell className="size-5" />
          </span>
          <h2 className="font-display text-lg font-semibold tracking-tight">Desk inbox is on Pro and Enterprise</h2>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            See new tokens, arrivals, failed WhatsApp sends, and plan updates in one place. Starter keeps the live queue
            only.
          </p>
          {canUpgrade ? (
            <Link
              href="/app/settings"
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-brand hover:bg-primary/90"
            >
              <Crown className="size-3.5" />
              Compare plans
            </Link>
          ) : (
            <p className="mt-4 text-xs text-muted-foreground">Ask the clinic owner to move to Pro.</p>
          )}
        </div>
      </Page>
    );
  }

  const channels = CHANNELS.map((channel) => {
    const items = list.filter((item) => channel.types === "all" || channel.types.includes(item.type));
    return { ...channel, items, unread: items.filter((item) => !item.readAt).length, last: items[0] ?? null };
  }).filter((channel) => channel.key === "all" || channel.items.length > 0);
  const active = channels.find((channel) => channel.key === channelKey) ?? channels[0]!;
  const q = search.trim().toLowerCase();
  const thread = active.items.filter((item) => (filter === "unread" ? !item.readAt : true) && (!q || `${item.title} ${item.body}`.toLowerCase().includes(q)));
  // Oldest at the top, newest at the bottom, the way a chat reads.
  const ordered = [...thread].reverse();
  const groups: Array<{ day: string; items: InboxItem[] }> = [];
  for (const item of ordered) {
    const day = dayLabel(item.createdAt, timezone, dateFormat);
    const last = groups.at(-1);
    if (last && last.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }

  return (
    <Page className="h-full max-h-full min-h-0 overflow-hidden">
      <h1 className="sr-only">Clinic inbox</h1>
      <ScrollToEnd target={threadBox} watch={`${active.key}:${filter}:${thread.length}:${openThread}`} />
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-[20px] bg-card ring-1 ring-border/60">
        {/* Conversations */}
        <aside className={cn("flex min-h-0 w-full flex-col border-r border-border/60 md:w-[20rem] lg:w-[22rem]", openThread && "hidden md:flex")}>
          <div className="flex items-center justify-between gap-2 px-4 pt-4">
            <p className="text-[15px] font-semibold">Alerts</p>
            {unreadCount > 0 ? (
              <button type="button" onClick={() => markAll.mutate()} disabled={markAll.isPending} className="inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline">
                <CheckCheck className="size-3.5" />
                Mark all read
              </button>
            ) : null}
          </div>
          <label className="mx-3 mt-3 flex h-10 items-center gap-2 rounded-xl bg-muted px-3">
            <Search className="size-4 text-muted-foreground" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search alerts" aria-label="Search alerts" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70" />
          </label>
          <ul className="mt-2 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {inbox.isPending
              ? [0, 1, 2, 3].map((row) => (
                  <li key={row} className="flex items-center gap-3 px-2 py-3">
                    <Skeleton className="size-11 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3 w-40" />
                    </div>
                  </li>
                ))
              : channels.map((channel) => {
                  const on = channel.key === active.key;
                  return (
                    <li key={channel.key}>
                      <button
                        type="button"
                        onClick={() => {
                          setChannelKey(channel.key);
                          setOpenThread(true);
                        }}
                        className={cn("flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition-colors", on ? "bg-primary/8" : "hover:bg-muted/60")}
                      >
                        <span className={cn("grid size-11 shrink-0 place-items-center rounded-full", channel.tone)}>
                          <channel.icon className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className={cn("truncate text-[14px]", channel.unread ? "font-semibold" : "font-medium")}>{channel.label}</span>
                            {channel.last ? <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{shortWhen(channel.last.createdAt, timezone, dateFormat)}</span> : null}
                          </span>
                          <span className="mt-0.5 flex items-center justify-between gap-2">
                            <span className={cn("truncate text-[12.5px]", channel.unread ? "text-foreground/80" : "text-muted-foreground")}>{channel.last ? channel.last.title : "Nothing yet"}</span>
                            {channel.unread ? <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">{channel.unread}</span> : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
          </ul>
        </aside>

        {/* Thread */}
        <section className={cn("min-h-0 flex-1 flex-col", openThread ? "flex" : "hidden md:flex")}>
          <header className="flex items-center gap-3 border-b border-border/60 px-3 py-3 sm:px-5">
            <button type="button" onClick={() => setOpenThread(false)} aria-label="Back to alerts" className="grid size-9 place-items-center rounded-xl hover:bg-muted md:hidden">
              <ArrowLeft className="size-4" />
            </button>
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", active.tone)}>
              <active.icon className="size-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">{active.label}</p>
              <p className="truncate text-[12px] text-muted-foreground">{active.hint}</p>
            </div>
            <Segmented
              label="Show"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All" },
                { value: "unread", label: "Unread", count: active.unread },
              ]}
            />
          </header>

          <div ref={threadBox} className="chat-wallpaper min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
            {inbox.isError ? (
              <p className="py-10 text-center text-sm text-destructive">{inbox.error instanceof ApiError ? inbox.error.message : "Could not load inbox."}</p>
            ) : groups.length === 0 && !inbox.isPending ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <span className="grid size-14 place-items-center rounded-full bg-card text-muted-foreground shadow-card">
                  <Inbox className="size-6" />
                </span>
                <p className="text-sm font-semibold">{q || filter !== "all" ? "Nothing matches" : "All caught up"}</p>
                <p className="max-w-xs text-xs text-muted-foreground">New bookings, arrivals and WhatsApp problems show up here as they happen.</p>
              </div>
            ) : (
              <div className="mx-auto flex max-w-2xl flex-col gap-1">
                {groups.map((group) => (
                  <div key={group.day} className="flex flex-col gap-2">
                    <div className="sticky top-0 z-10 my-2 flex justify-center">
                      <span className="rounded-full bg-card/95 px-3 py-1 text-[11.5px] font-medium text-muted-foreground shadow-2xs">{group.day}</span>
                    </div>
                    {group.items.map((item) => (
                      <Bubble
                        key={item.id}
                        item={item}
                        time={formatClinicLiveTime(new Date(item.createdAt), timezone)}
                        showType={active.key === "all"}
                        onOpen={() => {
                          if (!item.readAt) markOne.mutate(item.id);
                          router.push(item.href);
                        }}
                        onRead={() => markOne.mutate(item.id)}
                      />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </Page>
  );
}

type Channel = { key: string; label: string; hint: string; types: InboxType[] | "all"; icon: typeof Bell; tone: string };

/** Alerts grouped like chats: one conversation per kind of event. */
const CHANNELS: Channel[] = [
  { key: "all", label: "All alerts", hint: "Everything the desk should know", types: "all", icon: Bell, tone: "bg-primary/10 text-primary" },
  { key: "booking", label: "Bookings", hint: "New tokens and visits", types: ["booking"], icon: CalendarCheck, tone: "bg-primary/10 text-primary" },
  { key: "arrival", label: "Arrivals", hint: "Patients who reached the clinic", types: ["arrival"], icon: UserCheck, tone: "bg-success/10 text-success" },
  { key: "whatsapp", label: "WhatsApp problems", hint: "Messages that did not go out", types: ["whatsapp_failed"], icon: MessageCircleWarning, tone: "bg-destructive/10 text-destructive" },
  { key: "leave", label: "Leave", hint: "Doctors away and moved visits", types: ["leave"], icon: Plane, tone: "bg-info/10 text-info" },
  { key: "plan", label: "Plan and billing", hint: "Your ClinicTurn plan", types: ["plan"], icon: Crown, tone: "bg-warning/12 text-warning" },
  { key: "support", label: "Support", hint: "Replies from ClinicTurn", types: ["support"], icon: LifeBuoy, tone: "bg-warning/12 text-warning" },
  { key: "system", label: "Clinic alerts", hint: "Long waits, high readings and more", types: ["system"], icon: AlertTriangle, tone: "bg-destructive/10 text-destructive" },
];

function Bubble({ item, time, showType, onOpen, onRead }: { item: InboxItem; time: string; showType: boolean; onOpen: () => void; onRead: () => void }) {
  const unread = !item.readAt;
  return (
    <div className="flex">
      <div className={cn("relative max-w-[92%] rounded-2xl rounded-tl-md bg-card px-3.5 py-2.5 shadow-2xs sm:max-w-[80%]", unread && "ring-1 ring-primary/30")}>
        {showType ? <p className="mb-0.5 text-[11px] font-semibold text-primary">{typeLabel[item.type]}</p> : null}
        <p className={cn("text-[14px] leading-snug", unread ? "font-semibold" : "font-medium")}>{item.title}</p>
        <p className="mt-1 text-[13px] leading-relaxed text-foreground/75">{item.body}</p>
        <div className="mt-2 flex items-center justify-between gap-4">
          <button type="button" onClick={onOpen} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline">
            Open
            <ArrowUpRight className="size-3.5" />
          </button>
          <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
            {time}
            {unread ? (
              <button type="button" onClick={onRead} title="Mark as read" aria-label="Mark as read" className="text-primary">
                <Check className="size-3.5" />
              </button>
            ) : (
              <CheckCheck className="size-3.5 text-info" aria-label="Read" />
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Like a chat: the newest alert, at the bottom, is in view when a thread opens. */
function ScrollToEnd({ target, watch }: { target: RefObject<HTMLDivElement | null>; watch: string }) {
  useEffect(() => {
    const box = target.current;
    box?.scrollTo({ top: box.scrollHeight });
  }, [target, watch]);
  return null;
}

function dayLabel(iso: string, timezone: string, dateFormat: "DD/MM/YYYY") {
  const today = getClinicToday(timezone);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date(iso));
  if (day === today) return "Today";
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  if (day === yesterday) return "Yesterday";
  return formatClinicLiveDate(new Date(iso), timezone, dateFormat);
}

function shortWhen(iso: string, timezone: string, dateFormat: "DD/MM/YYYY") {
  const label = dayLabel(iso, timezone, dateFormat);
  return label === "Today" ? formatClinicLiveTime(new Date(iso), timezone) : label;
}
