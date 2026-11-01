"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { inboxQuery, markInboxRead, markInboxReadAll, type InboxItem, type InboxType } from "@/api/inbox/inbox.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Skeleton } from "@/components/ui/skeleton";
import { formatClinicLiveDate, formatClinicLiveTime, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Crown, Inbox } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

type Filter = "all" | "unread";

const typeLabel: Record<InboxType, string> = {
  booking: "Booking",
  arrival: "Arrival",
  whatsapp_failed: "WhatsApp",
  support: "Support",
  plan: "Plan",
  leave: "Leave",
};

export function InboxScreen() {
  const session = useQuery(sessionQuery);
  const queryClient = useQueryClient();
  const router = useRouter();
  const clinic = session.data?.clinic;
  const allowed = clinic?.allowStaffInbox === true;
  const inbox = useQuery({ ...inboxQuery, enabled: allowed, refetchInterval: 30_000, refetchIntervalInBackground: false });
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat: "DD/MM/YYYY" | "MM/DD/YYYY" = clinic?.dateFormat || "DD/MM/YYYY";
  const role = session.data?.role;
  const canUpgrade = role === "owner";

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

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
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((item) => {
      if (filter === "unread" && item.readAt) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        typeLabel[item.type].toLowerCase().includes(q)
      );
    });
  }, [list, filter, search]);

  if (!allowed) {
    return (
      <Page className="h-full max-h-full min-h-0 overflow-hidden">
      <h1 className="sr-only">Clinic inbox</h1>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-16 text-center">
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
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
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

  return (
    <Page className="h-full max-h-full min-h-0 overflow-hidden">
      <h1 className="sr-only">Clinic inbox</h1>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card">
        <div className="shrink-0 border-b border-border px-3 py-3 sm:px-4">
          <ListToolbar
            search={search}
            onSearch={setSearch}
            placeholder="Search inbox"
            filterTitle="Filter inbox"
            activeCount={filter !== "all" ? 1 : 0}
            onReset={() => setFilter("all")}
            primary={
              unreadCount > 0 ? (
                <Button size="sm" type="button" variant="outline" onClick={() => markAll.mutate()} disabled={markAll.isPending}>
                  <CheckCheck className="size-3.5" />
                  Mark all read
                </Button>
              ) : undefined
            }
            filters={
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "all", label: "All", count: list.length },
                    { key: "unread", label: "Unread", count: unreadCount },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setFilter(pill.key)}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap sm:py-1",
                      filter === pill.key
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {pill.label} ({pill.count})
                  </button>
                ))}
              </div>
            }
          />
        </div>

        {inbox.isPending ? (
          <div className="flex flex-col gap-2 p-4">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="flex items-start gap-3 rounded-xl border border-border/60 px-3 py-3">
                <Skeleton className="mt-0.5 size-9 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-48 max-w-full" />
                  <Skeleton className="h-3 w-full max-w-md" />
                  <Skeleton className="h-3 w-24" />
                </div>
                <Skeleton className="h-6 w-14 shrink-0 rounded-lg" />
              </div>
            ))}
          </div>
        ) : inbox.isError ? (
          <div className="px-4 py-10 text-center text-sm text-destructive">
            {inbox.error instanceof ApiError ? inbox.error.message : "Could not load inbox."}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-16 text-center">
            <Inbox className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium">{search || filter !== "all" ? "No matching alerts." : "Inbox is clear."}</p>
            <p className="max-w-sm text-xs text-muted-foreground">
              New tokens, arrivals, and failed WhatsApp sends show up here. Message text is never stored.
            </p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto">
            <ul className="divide-y divide-border/70">
              {filtered.map((item) => (
                <InboxRow
                  key={item.id}
                  item={item}
                  timezone={timezone}
                  dateFormat={dateFormat}
                  onOpen={() => {
                    if (!item.readAt) markOne.mutate(item.id);
                    router.push(item.href);
                  }}
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </Page>
  );
}

function InboxRow({
  item,
  timezone,
  dateFormat,
  onOpen,
}: {
  item: InboxItem;
  timezone: string;
  dateFormat: "DD/MM/YYYY" | "MM/DD/YYYY";
  onOpen: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-muted/60",
          !item.readAt && "bg-primary/5",
        )}
      >
        <span
          className={cn(
            "mt-1 size-2 shrink-0 rounded-full",
            item.readAt ? "bg-border" : "bg-primary",
          )}
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-3">
            <span className="truncate text-sm font-semibold">{item.title}</span>
            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
              {formatWhen(item.createdAt, timezone, dateFormat)}
            </span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">{item.body}</span>
          <span className="mt-1 inline-flex rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
            {typeLabel[item.type]}
          </span>
        </span>
      </button>
    </li>
  );
}

function formatWhen(iso: string, timezone: string, dateFormat: "DD/MM/YYYY" | "MM/DD/YYYY") {
  const today = getClinicToday(timezone);
  const day = iso.slice(0, 10);
  const time = formatClinicLiveTime(new Date(iso), timezone);
  if (day === today) return time;
  return `${formatClinicLiveDate(new Date(iso), timezone, dateFormat)} · ${time}`;
}
