"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { inboxQuery, inboxWords, markInboxRead, markInboxReadAll, type InboxItem, type InboxType } from "@/api/inbox/inbox.api";
import { Page } from "@/components/shell/page";
import { Skeleton } from "@/components/ui/skeleton";
import { formatClinicLiveDate, formatClinicLiveTime, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bell, CalendarCheck, Check, CheckCheck, ChevronRight, Crown, Inbox, LifeBuoy, MessageCircleWarning, Plane, UserCheck } from "lucide-react";
import { SearchInput } from "@/components/ui/search-input";
import { Segmented } from "@/components/ui/panel-kit";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type Filter = "all" | "unread";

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
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center-safe overflow-y-auto [&>*]:shrink-0 rounded-2xl border border-border/80 bg-card px-4 py-6 text-center shadow-card">
          <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Bell className="size-5" />
          </span>
          <h2 className="font-display text-lg font-semibold tracking-tight">Alerts are on Pro and Enterprise</h2>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            New bookings, arrivals, WhatsApp problems and plan updates in one place. Starter keeps the live queue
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
    return { ...channel, items, unread: items.filter((item) => !item.readAt).length };
  }).filter((channel) => channel.key === "all" || channel.items.length > 0);
  const active = channels.find((channel) => channel.key === channelKey) ?? channels[0]!;
  const q = search.trim().toLowerCase();
  // Newest first, grouped by day.
  const shown = active.items.filter(
    (item) => (filter === "unread" ? !item.readAt : true) && (!q || `${item.title} ${item.body}`.toLowerCase().includes(q)),
  );
  const groups: Array<{ day: string; items: InboxItem[] }> = [];
  for (const item of shown) {
    const day = dayLabel(item.createdAt, timezone, dateFormat);
    const last = groups.at(-1);
    if (last && last.day === day) last.items.push(item);
    else groups.push({ day, items: [item] });
  }
  const open = (item: InboxItem) => {
    if (!item.readAt) markOne.mutate(item.id);
    router.push(item.href);
  };

  return (
    <Page className="h-full max-h-full min-h-0 overflow-hidden">
      <h1 className="sr-only">Clinic inbox</h1>
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-card">
        {/* Kinds of alert, on a computer */}
        <nav aria-label="Kinds of alert" className="hidden w-60 shrink-0 flex-col gap-0.5 border-r border-border/70 p-3 lg:flex xl:w-64">
          <p className="px-2 pt-1 pb-2 text-[12px] font-medium text-muted-foreground">Show</p>
          {channels.map((channel) => {
            const on = channel.key === active.key;
            return (
              <button
                key={channel.key}
                type="button"
                onClick={() => setChannelKey(channel.key)}
                aria-pressed={on}
                className={cn(
                  "flex h-10 items-center gap-2.5 rounded-xl px-2.5 text-left text-[13.5px] transition-colors",
                  on ? "bg-primary/10 font-semibold text-primary" : "font-medium text-foreground/80 hover:bg-muted",
                )}
              >
                <channel.icon className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{channel.label}</span>
                {channel.unread ? (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground tabular-nums">
                    {channel.unread}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="shrink-0 space-y-3 border-b border-border/70 px-3 pt-3 pb-3 sm:px-5 sm:pt-4">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="text-[16px] font-semibold text-foreground">{active.label}</h2>
                <p className="truncate text-[12.5px] text-muted-foreground">
                  {active.unread > 0 ? `${active.unread} new · ` : ""}
                  {active.hint}
                </p>
              </div>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={() => markAll.mutate()}
                  disabled={markAll.isPending}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border/80 px-3 text-[12.5px] font-semibold text-foreground hover:bg-muted disabled:opacity-60"
                >
                  <CheckCheck className="size-4 text-primary" />
                  <span className="hidden sm:inline">Mark all read</span>
                  <span className="sm:hidden">All read</span>
                </button>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <SearchInput value={search} onChange={setSearch} placeholder="Search alerts" />
              <Segmented
                label="Show"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "all", label: "All" },
                  { value: "unread", label: "New", count: active.unread },
                ]}
              />
            </div>
            {/* Kinds of alert, on a phone or tablet */}
            <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 [scrollbar-width:none] sm:-mx-5 sm:px-5 lg:hidden">
              {channels.map((channel) => {
                const on = channel.key === active.key;
                return (
                  <button
                    key={channel.key}
                    type="button"
                    onClick={() => setChannelKey(channel.key)}
                    aria-pressed={on}
                    className={cn(
                      "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition-colors",
                      on ? "bg-primary/12 text-primary" : "bg-muted text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {channel.short}
                    {channel.unread ? <span className="tabular-nums opacity-80">{channel.unread}</span> : null}
                  </button>
                );
              })}
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {inbox.isPending ? (
              <ul>
                {[0, 1, 2, 3, 4].map((row) => (
                  <li key={row} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                    <Skeleton className="size-10 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-3 w-64 max-w-full" />
                    </div>
                  </li>
                ))}
              </ul>
            ) : inbox.isError ? (
              <p className="py-10 text-center text-sm text-destructive">{inbox.error instanceof ApiError ? inbox.error.message : "Could not load the alerts."}</p>
            ) : groups.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-6 py-16 text-center">
                <span className="grid size-14 place-items-center rounded-full bg-muted text-muted-foreground">
                  <Inbox className="size-6" />
                </span>
                <p className="text-[14.5px] font-semibold">{q ? "Nothing matches" : filter === "unread" ? "No new alerts" : "Nothing here yet"}</p>
                <p className="max-w-xs text-[13px] text-muted-foreground">New bookings, arrivals and WhatsApp problems show here as they happen.</p>
              </div>
            ) : (
              groups.map((group) => (
                <section key={group.day} aria-label={group.day}>
                  <p className="sticky top-0 z-10 border-b border-border/50 bg-card/95 px-4 py-1.5 text-[12px] font-medium text-muted-foreground backdrop-blur sm:px-5">
                    {group.day}
                  </p>
                  <ul className="divide-y divide-border/50">
                    {group.items.map((item) => (
                      <AlertRow
                        key={item.id}
                        item={item}
                        time={formatClinicLiveTime(new Date(item.createdAt), timezone)}
                        onOpen={() => open(item)}
                        onRead={() => markOne.mutate(item.id)}
                      />
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
        </section>
      </div>
    </Page>
  );
}

type Channel = { key: string; label: string; short: string; hint: string; types: InboxType[] | "all"; icon: typeof Bell; tone: string };

/** One list of alerts, filtered by kind. */
const CHANNELS: Channel[] = [
  { key: "all", label: "All alerts", short: "All", hint: "Everything the desk should know", types: "all", icon: Bell, tone: "bg-primary/10 text-primary" },
  { key: "booking", label: "Bookings", short: "Bookings", hint: "New and changed visits", types: ["booking"], icon: CalendarCheck, tone: "bg-primary/10 text-primary" },
  { key: "arrival", label: "Arrivals", short: "Arrivals", hint: "Patients who reached the clinic", types: ["arrival"], icon: UserCheck, tone: "bg-success/10 text-success" },
  { key: "whatsapp", label: "WhatsApp problems", short: "WhatsApp", hint: "Messages that did not go out", types: ["whatsapp_failed"], icon: MessageCircleWarning, tone: "bg-destructive/10 text-destructive" },
  { key: "leave", label: "Leave", short: "Leave", hint: "Doctors away and moved visits", types: ["leave"], icon: Plane, tone: "bg-info/10 text-info" },
  { key: "plan", label: "Plan and billing", short: "Plan", hint: "Your ClinicTurn plan", types: ["plan"], icon: Crown, tone: "bg-warning/12 text-warning" },
  { key: "support", label: "Support", short: "Support", hint: "Replies from ClinicTurn and patients asking for help", types: ["support"], icon: LifeBuoy, tone: "bg-warning/12 text-warning" },
  { key: "system", label: "Clinic alerts", short: "Clinic", hint: "Long waits, high readings and more", types: ["system"], icon: AlertTriangle, tone: "bg-destructive/10 text-destructive" },
];

function channelFor(type: InboxType) {
  return CHANNELS.find((channel) => channel.types !== "all" && channel.types.includes(type)) ?? CHANNELS[0]!;
}

function AlertRow({ item, time, onOpen, onRead }: { item: InboxItem; time: string; onOpen: () => void; onRead: () => void }) {
  const unread = !item.readAt;
  const channel = channelFor(item.type);
  return (
    <li className={cn("group relative flex items-start gap-1 pr-2 transition-colors hover:bg-muted/40 sm:pr-3", unread && "bg-primary/[0.035]")}>
      {unread ? <span className="absolute top-5 left-1.5 size-1.5 rounded-full bg-primary sm:left-2" aria-hidden="true" /> : null}
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-start gap-3 py-3 pl-4 text-left outline-none focus-visible:bg-muted/60 sm:pl-5">
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", channel.tone)}>
          <channel.icon className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className={cn("min-w-0 truncate text-[14px]", unread ? "font-semibold text-foreground" : "font-medium text-foreground/85")}>
              {inboxWords(item.title)}
            </span>
            <span className="shrink-0 text-[11.5px] text-muted-foreground tabular-nums">{time}</span>
          </span>
          <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-muted-foreground">{inboxWords(item.body)}</span>
        </span>
        <ChevronRight className="mt-2.5 size-4 shrink-0 text-muted-foreground/50 group-hover:text-muted-foreground" aria-hidden="true" />
      </button>
      {unread ? (
        <button
          type="button"
          onClick={onRead}
          title="Mark as read"
          aria-label={`Mark as read: ${inboxWords(item.title)}`}
          className="mt-2.5 grid size-8 shrink-0 place-items-center rounded-lg text-primary hover:bg-primary/10"
        >
          <Check className="size-4" />
        </button>
      ) : null}
    </li>
  );
}

function dayLabel(iso: string, timezone: string, dateFormat: "DD/MM/YYYY") {
  const today = getClinicToday(timezone);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date(iso));
  if (day === today) return "Today";
  const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  if (day === yesterday) return "Yesterday";
  return formatClinicLiveDate(new Date(iso), timezone, dateFormat);
}
