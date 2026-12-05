"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { inboxQuery, inboxWords, markInboxRead } from "@/api/inbox/inbox.api";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function InboxBell() {
  const session = useQuery(sessionQuery);
  const [open, setOpen] = useState(false);
  const allowed = session.data?.clinic?.allowStaffInbox === true;
  const role = session.data?.role;
  const doctor = role === "doctor";
  const desk = role === "owner" || role === "receptionist";
  const inbox = useQuery({
    ...inboxQuery,
    enabled: doctor || (allowed && desk),
    // New alerts arrive through the sync check (useClinicSync), not a timer.
    staleTime: 5 * 60_000,
  });
  const queryClient = useQueryClient();
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const unread = inbox.data?.unreadCount ?? 0;
  const preview = (inbox.data?.items ?? []).slice(0, 5);

  const markOne = useMutation({
    mutationFn: (id: string) => markInboxRead(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: inboxQuery.queryKey });
      const previous = queryClient.getQueryData(inboxQuery.queryKey);
      queryClient.setQueryData(inboxQuery.queryKey, (current) => {
        if (!current) return current;
        const now = new Date().toISOString();
        const wasUnread = current.items.some((item) => item.id === id && !item.readAt);
        return {
          ...current,
          unreadCount: wasUnread ? Math.max(0, current.unreadCount - 1) : current.unreadCount,
          items: current.items.map((item) =>
            item.id === id ? { ...item, readAt: item.readAt ?? now } : item,
          ),
        };
      });
      return { previous };
    },
    onError: (_err, _id, context) => {
      if (context?.previous) queryClient.setQueryData(inboxQuery.queryKey, context.previous);
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: inboxQuery.queryKey });
    },
  });

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  if (doctor) {
    return (
      <div className="relative" ref={root}>
        <button
          type="button"
          aria-label={unread > 0 ? `${unread} patients waiting` : "Waiting alerts"}
          onClick={() => setOpen((value) => !value)}
          className="relative grid size-9 place-items-center rounded-lg border border-border text-foreground hover:bg-muted"
        >
          <Bell className="size-4" />
          {unread > 0 ? (
            <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </button>
        {open ? (
          <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-card shadow-lg">
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <p className="text-xs font-semibold">Patients waiting</p>
              <Link href="/app/doctor" onClick={() => setOpen(false)} className="text-[11px] font-medium text-primary">
                Doctor desk
              </Link>
            </div>
            {preview.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-muted-foreground">No one is waiting.</p>
            ) : (
              <ul className="max-h-80 overflow-auto">
                {preview.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!item.readAt) markOne.mutate(item.id);
                        setOpen(false);
                        router.push("/app/doctor");
                      }}
                      className={cn(
                        "flex w-full flex-col gap-0.5 px-3 py-2.5 text-left hover:bg-muted/60",
                        !item.readAt && "bg-primary/5",
                      )}
                    >
                      <span className="truncate text-xs font-semibold">{inboxWords(item.title)}</span>
                      <span className="truncate text-[11px] text-muted-foreground">{inboxWords(item.body)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    );
  }

  if (!desk || !allowed) return null;

  return (
    <div className="relative" ref={root}>
      <button
        type="button"
        aria-label={unread > 0 ? `${unread} unread alerts` : "Inbox"}
        onClick={() => setOpen((value) => !value)}
        className="relative grid size-9 place-items-center rounded-lg border border-border text-foreground hover:bg-muted"
      >
        <Bell className="size-4" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-card shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <p className="text-xs font-semibold">Inbox</p>
            <Link href="/app/inbox" onClick={() => setOpen(false)} className="text-[11px] font-medium text-primary">
              View all
            </Link>
          </div>
          {preview.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs text-muted-foreground">No alerts yet.</p>
          ) : (
            <ul className="max-h-80 overflow-auto">
              {preview.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!item.readAt) markOne.mutate(item.id);
                      setOpen(false);
                      router.push(item.href);
                    }}
                    className={cn(
                      "flex w-full flex-col gap-0.5 px-3 py-2.5 text-left hover:bg-muted/60",
                      !item.readAt && "bg-primary/5",
                    )}
                  >
                    <span className="truncate text-xs font-semibold">{inboxWords(item.title)}</span>
                    <span className="truncate text-[11px] text-muted-foreground">{inboxWords(item.body)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
