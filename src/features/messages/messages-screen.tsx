"use client";

import { ResponsiveTable } from "@/components/ui/responsive-table";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { messagesQuery, simulateMessage } from "@/api/messages/messages.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { formatClinicLiveDate, formatClinicLiveTime, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCheck,
  Clock,
  Crown,
  MessageSquare,
  Send,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";

type Filter = "all" | "outbound" | "inbound" | "failed";

const emptySubscribe = () => () => {};

export function MessagesScreen() {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const allowed = clinic?.allowDedicatedWhatsApp === true;
  const canUpgrade = session.data?.role === "owner";
  const messages = useQuery({ ...messagesQuery, enabled: allowed });
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [phone, setPhone] = useState("919800000010");
  const [text, setText] = useState("BOOK city-clinic");
  const [reply, setReply] = useState("");
  const [open, setOpen] = useState(false);
  const isLocal = useSyncExternalStore(emptySubscribe, () => isLocalhost(), () => false);

  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat = clinic?.dateFormat || "DD/MM/YYYY";
  const slug = clinic?.slug ?? "city-clinic";

  const simulate = useMutation({
    mutationFn: () => simulateMessage(phone, text),
    onSuccess: async (result) => {
      setReply(result.reply);
      await queryClient.invalidateQueries({ queryKey: messagesQuery.queryKey });
    },
    onError: (reason) => setReply(reason instanceof ApiError ? reason.message : "Send failed"),
  });

  const list = useMemo(() => messages.data ?? [], [messages.data]);
  const outboundCount = list.filter((m) => isOutbound(m.direction)).length;
  const inboundCount = list.filter((m) => isInbound(m.direction)).length;
  const failedCount = list.filter((m) => m.status === "failed").length;

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((m) => {
      if (filter === "outbound" && !isOutbound(m.direction)) return false;
      if (filter === "inbound" && !isInbound(m.direction)) return false;
      if (filter === "failed" && m.status !== "failed") return false;
      if (!q) return true;
      const masked = maskPhoneLast4(m.to);
      return (
        (m.patientName ?? "").toLowerCase().includes(q) ||
        (m.body ?? "").toLowerCase().includes(q) ||
        (m.template ?? "").replaceAll("_", " ").toLowerCase().includes(q) ||
        (m.tokenNo != null && String(m.tokenNo).includes(q)) ||
        m.status.toLowerCase().includes(q) ||
        (masked ? masked.toLowerCase().includes(q) : false)
      );
    });
  }, [list, filter, search]);

  const pills: Array<{ key: Filter; label: string; count: number }> = [
    { key: "all", label: "All", count: list.length },
    { key: "outbound", label: "Sent", count: outboundCount },
    { key: "inbound", label: "Replies", count: inboundCount },
    { key: "failed", label: "Failed", count: failedCount },
  ];

  if (!allowed) {
    return (
      <Page className="h-full max-h-full min-h-0 overflow-hidden">
        <h1 className="sr-only">WhatsApp messages</h1>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-16 text-center">
          <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <MessageSquare className="size-5" />
          </span>
          <h2 className="font-display text-lg font-semibold tracking-tight">Message log is on Pro and Enterprise</h2>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            Track WhatsApp delivery, retries, and failed sends from the desk. Starter still sends booking and turn
            alerts on the shared platform number.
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
      <h1 className="sr-only">WhatsApp messages</h1>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-card">
        <div className="shrink-0 border-b border-border px-3 py-3 sm:px-4">
          <ListToolbar
            search={search}
            onSearch={setSearch}
            placeholder="Search patient, token or type"
            filterTitle="Filter messages"
            activeCount={filter !== "all" ? 1 : 0}
            onReset={() => setFilter("all")}
            primary={
              isLocal ? (
                <Button size="sm" type="button" variant="outline" onClick={() => setOpen(true)}>
                  Test bot
                </Button>
              ) : undefined
            }
            filters={
              <div className="flex flex-wrap items-center gap-1.5">
                {pills.map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setFilter(pill.key)}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap sm:py-1",
                      filter === pill.key
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground",
                      pill.key === "failed" && pill.count > 0 && filter !== "failed" && "text-destructive",
                    )}
                  >
                    {pill.label} ({pill.count})
                  </button>
                ))}
              </div>
            }
          />
        </div>

        {messages.isPending ? (
          <div className="flex flex-col gap-2 p-4">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="flex items-center gap-3 rounded-xl border border-border/60 px-3 py-3">
                <Skeleton className="size-9 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-44 max-w-full" />
                  <Skeleton className="h-3 w-32 max-w-[70%]" />
                </div>
                <Skeleton className="h-6 w-16 shrink-0 rounded-lg" />
                <Skeleton className="hidden h-4 w-20 sm:block" />
              </div>
            ))}
          </div>
        ) : filteredList.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-16 text-center">
            <MessageSquare className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium">
              {search || filter !== "all" ? "No matching messages." : "No WhatsApp traffic yet."}
            </p>
            <p className="max-w-sm text-xs text-muted-foreground">
              Turn alerts and reminders show up here after they are sent. Message text is not stored on this screen.
            </p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto">
            <ResponsiveTable className=" w-full min-w-[760px] table-fixed border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-card">
                <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="w-[18%] px-4 py-2.5">When</th>
                  <th className="w-[12%] px-4 py-2.5">Direction</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="w-[20%] px-4 py-2.5">Patient</th>
                  <th className="w-[10%] px-4 py-2.5">Token</th>
                  <th className="w-[14%] px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredList.map((message) => {
                  const outbound = isOutbound(message.direction);
                  return (
                    <tr key={message.id} className="border-b border-border/70 last:border-0">
                      <td data-label="When" className="px-4 py-3 align-middle">
                        <p className="tabular-nums text-xs font-medium">
                          {formatMessageWhen(message.createdAt, timezone, dateFormat)}
                        </p>
                      </td>
                      <td data-label="Direction" className="px-4 py-3 align-middle">
                        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                          {outbound ? (
                            <ArrowUpRight className="size-3.5 text-primary" />
                          ) : (
                            <ArrowDownLeft className="size-3.5" />
                          )}
                          {outbound ? "Sent" : "Reply"}
                        </span>
                      </td>
                      <td data-label="Type" className="px-4 py-3 align-middle">
                        <p className="truncate font-medium capitalize">{typeLabel(message.template, message.direction)}</p>
                        {!outbound && message.body ? (
                          <p className="mt-0.5 line-clamp-2 max-w-xs break-words text-xs text-foreground/80" title={message.body}>
                            “{message.body}”
                          </p>
                        ) : null}
                        {message.error ? (
                          <p className="mt-0.5 truncate text-[11px] text-destructive">{message.error}</p>
                        ) : message.attempts > 1 ? (
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {message.attempts} of 3 attempts
                          </p>
                        ) : null}
                      </td>
                      <td data-label="Patient" className="px-4 py-3 align-middle">
                        <p className="truncate font-medium">{message.patientName ?? "—"}</p>
                        {maskPhoneLast4(message.to) ? (
                          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                            {maskPhoneLast4(message.to)}
                          </p>
                        ) : null}
                      </td>
                      <td data-label="Token" className="px-4 py-3 align-middle">
                        {message.tokenNo != null ? (
                          <span className="font-mono text-xs font-semibold text-primary">#{message.tokenNo}</span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td data-label="Status" className="px-4 py-3 align-middle">
                        <StatusPill status={message.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </ResponsiveTable>
          </div>
        )}
      </div>

      <Modal
        open={open}
        title="Test WhatsApp bot"
        description="Local only. Commands: BOOK, STATUS, CANCEL, HELP. Phone and reply stay on this screen."
        onClose={() => setOpen(false)}
      >
        <form
          className="mt-2 flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            simulate.mutate();
          }}
        >
          <label className="label">
            Patient number
            <input
              className="field font-mono"
              placeholder="919800000010"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              required
            />
          </label>
          <label className="label">
            Command
            <input
              className="field font-mono"
              placeholder={`BOOK ${slug}`}
              value={text}
              onChange={(event) => setText(event.target.value)}
              required
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {[`BOOK ${slug}`, "STATUS", "CANCEL", "HELP"].map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => setText(cmd)}
                className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[11px] hover:border-primary/40"
              >
                {cmd}
              </button>
            ))}
          </div>
          <Button type="submit" disabled={simulate.isPending}>
            <Send className="size-4" />
            {simulate.isPending ? "Sending…" : "Send test"}
          </Button>
          {reply ? (
            <pre className="whitespace-pre-wrap rounded-lg border border-border bg-muted/50 p-3 text-xs">{reply}</pre>
          ) : null}
        </form>
      </Modal>
    </Page>
  );
}

function isOutbound(direction: string) {
  return direction === "outbound" || direction === "out";
}

function isInbound(direction: string) {
  return direction === "inbound" || direction === "in";
}

function isLocalhost() {
  return window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
}

function maskPhoneLast4(phone?: string | null) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 4) return "••••";
  return `•••• ${digits.slice(-4)}`;
}

function typeLabel(template: string | null, direction: string) {
  // A message with no template is a chat line: the patient's own words, or the bot answering them.
  if (!template) return isInbound(direction) ? "Patient reply" : "Bot reply";
  return template.replaceAll("_", " ");
}

function formatMessageWhen(
  iso: string,
  timezone: string,
  dateFormat: "DD/MM/YYYY",
) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const time = formatClinicLiveTime(date, timezone);
  if (getClinicToday(timezone, date) === getClinicToday(timezone)) return time;
  return `${formatClinicLiveDate(date, timezone, dateFormat)} · ${time}`;
}

function StatusPill({ status }: { status: string }) {
  if (status === "read" || status === "delivered") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
        <CheckCheck className="size-3 text-emerald-600 dark:text-emerald-400" />
        <span className="capitalize">{status}</span>
      </span>
    );
  }
  if (status === "sent") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
        <CheckCheck className="size-3" />
        <span className="capitalize">{status}</span>
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-semibold text-destructive">
        <AlertCircle className="size-3" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground capitalize">
      <Clock className="size-3" />
      {status}
    </span>
  );
}
