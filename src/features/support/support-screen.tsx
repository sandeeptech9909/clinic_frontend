"use client";

import { Input, textareaClass } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { ResponsiveTable } from "@/components/ui/responsive-table";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import {
  createSupportTicket,
  replySupportTicket,
  supportTicketsQuery,
  type SupportCategory,
  type SupportStatus,
  type SupportTicket,
} from "@/api/support/support.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { formatClinicLiveDate, formatClinicLiveTime, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Crown, LifeBuoy, Lock, MessageSquare, Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

type Filter = "all" | "open" | "waiting" | "resolved";

const categories: Array<{ id: SupportCategory; label: string }> = [
  { id: "queue", label: "Queue / tokens" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "billing", label: "Billing / plan" },
  { id: "account", label: "Staff / login" },
  { id: "other", label: "Other" },
];

export function SupportScreen() {
  const session = useQuery(sessionQuery);
  const queryClient = useQueryClient();
  const clinic = session.data?.clinic;
  const allowed = clinic?.allowPrioritySupport === true;
  const tickets = useQuery({ ...supportTicketsQuery, enabled: allowed });
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat: "DD/MM/YYYY" = clinic?.dateFormat || "DD/MM/YYYY";
  const role = session.data?.role;
  const canCreate = role === "owner";

  const searchParams = useSearchParams();
  const deepTicketId = searchParams.get("ticketId")?.trim() ?? "";

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [compose, setCompose] = useState(false);
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<SupportCategory>("queue");
  const [reply, setReply] = useState("");

  useEffect(() => {
    if (!deepTicketId || !tickets.data?.tickets) return;
    const match = tickets.data.tickets.find((row) => row.id === deepTicketId);
    if (match) setSelected(match);
  }, [deepTicketId, tickets.data?.tickets]);

  const create = useMutation({
    mutationFn: () => createSupportTicket({ subject, body, category }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: supportTicketsQuery.queryKey });
      setCompose(false);
      setSubject("");
      setBody("");
      setSelected(result.ticket);
    },
  });

  const sendReply = useMutation({
    mutationFn: () => {
      if (!selected) throw new Error("No ticket");
      return replySupportTicket(selected.id, reply);
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: supportTicketsQuery.queryKey });
      setSelected(result.ticket);
      setReply("");
    },
  });

  const list = useMemo(() => tickets.data?.tickets ?? [], [tickets.data?.tickets]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return list.filter((ticket) => {
      if (filter !== "all" && ticket.status !== filter) return false;
      if (!q) return true;
      return (
        ticket.subject.toLowerCase().includes(q) ||
        ticket.category.toLowerCase().includes(q) ||
        ticket.status.toLowerCase().includes(q)
      );
    });
  }, [list, filter, search]);

  const pills: Array<{ key: Filter; label: string; count: number }> = [
    { key: "all", label: "All", count: list.length },
    { key: "open", label: "Open", count: list.filter((t) => t.status === "open").length },
    { key: "waiting", label: "Waiting", count: list.filter((t) => t.status === "waiting").length },
    { key: "resolved", label: "Resolved", count: list.filter((t) => t.status === "resolved").length },
  ];

  if (!allowed) {
    return (
      <Page className="h-full max-h-full min-h-0 overflow-hidden">
      <h1 className="sr-only">Clinic support</h1>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-16 text-center">
          <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
            <Lock className="size-5" />
          </span>
          <h2 className="font-display text-lg font-semibold tracking-tight">Priority support is on Enterprise</h2>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            Open a ticket with the platform team for WhatsApp, billing, or queue issues. Starter and Pro keep email-only
            help. Upgrade to unlock the desk.
          </p>
          {canCreate ? (
            <Link
              href="/app/settings"
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <Crown className="size-3.5" />
              Compare plans
            </Link>
          ) : (
            <p className="mt-4 text-xs text-muted-foreground">Ask the clinic owner to move to Enterprise.</p>
          )}
        </div>
      </Page>
    );
  }

  return (
    <Page className="h-full max-h-full min-h-0 overflow-hidden">
      <h1 className="sr-only">Clinic support</h1>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-card">
        <div className="shrink-0 border-b border-border px-3 py-3 sm:px-4">
          <ListToolbar
            search={search}
            onSearch={setSearch}
            placeholder="Search subject or type"
            filterTitle="Filter tickets"
            activeCount={filter !== "all" ? 1 : 0}
            onReset={() => setFilter("all")}
            primary={
              canCreate ? (
                <Button size="sm" type="button" onClick={() => setCompose(true)} className="gap-1.5 shadow-brand font-semibold">
                  <Plus className="size-3.5" />
                  New ticket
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
                    )}
                  >
                    {pill.label} ({pill.count})
                  </button>
                ))}
              </div>
            }
          />
        </div>

        {tickets.isPending ? (
          <div className="flex flex-col gap-2 p-4">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="flex items-start gap-3 rounded-xl border border-border/60 px-3 py-3">
                <Skeleton className="mt-0.5 size-9 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-52 max-w-full" />
                  <Skeleton className="h-3 w-full max-w-sm" />
                </div>
                <Skeleton className="h-6 w-16 shrink-0 rounded-lg" />
              </div>
            ))}
          </div>
        ) : tickets.isError ? (
          <div className="px-4 py-10 text-center text-sm text-destructive">
            {tickets.error instanceof ApiError ? tickets.error.message : "Could not load tickets."}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-16 text-center">
            <LifeBuoy className="size-6 text-muted-foreground" />
            <p className="text-sm font-medium">{search || filter !== "all" ? "No matching tickets." : "No tickets yet."}</p>
            <p className="max-w-sm text-xs text-muted-foreground">
              Enterprise clinics reach the platform team here. Do not put a patient phone or visit reason in the ticket.
            </p>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto">
            <ResponsiveTable className=" w-full min-w-[720px] table-fixed border-collapse text-sm">
              <thead className="sticky top-0 z-10 bg-card">
                <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="w-[18%] px-4 py-2.5">When</th>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="w-[16%] px-4 py-2.5">Type</th>
                  <th className="w-[14%] px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((ticket) => (
                  <tr
                    key={ticket.id}
                    className="cursor-pointer border-b border-border/70 last:border-0 hover:bg-muted/40"
                    onClick={() => setSelected(ticket)}
                  >
                    <td data-label="Updated" className="px-4 py-3 align-middle">
                      <p className="tabular-nums text-xs font-medium">{formatWhen(ticket.updatedAt, timezone, dateFormat)}</p>
                    </td>
                    <td data-label="Subject" className="px-4 py-3 align-middle">
                      <button type="button" onClick={() => setSelected(ticket)} className="max-w-full text-left font-medium hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">{ticket.subject}</button>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {ticket.replies.length} {ticket.replies.length === 1 ? "reply" : "replies"}
                      </p>
                    </td>
                    <td data-label="Type" className="px-4 py-3 align-middle capitalize text-xs text-muted-foreground">
                      {ticket.category}
                    </td>
                    <td data-label="Status" className="px-4 py-3 align-middle">
                      <StatusPill status={ticket.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </ResponsiveTable>
          </div>
        )}
      </div>

      <Modal
        open={compose}
        title="New support ticket"
        description="The platform team reads this. Skip patient phones and visit reasons."
        onClose={() => setCompose(false)}
      >
        <form
          className="mt-2 flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-muted-foreground">Type</span>
            <Select
              className="h-9 text-sm"
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportCategory)}
            >
              {categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-muted-foreground">Subject</span>
            <Input
              className="h-9 text-sm"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="WhatsApp alerts stopped this morning"
              required
              minLength={4}
              maxLength={140}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-muted-foreground">Details</span>
            <textarea
              className={cn(textareaClass, "min-h-28 py-2 text-sm")}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="What broke, when it started, and what you already tried."
              required
              minLength={8}
              maxLength={2000}
            />
          </label>
          {create.error instanceof ApiError ? (
            <p className="text-xs text-destructive">{create.error.message}</p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCompose(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Sending…" : "Send ticket"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(selected)}
        title={selected?.subject ?? "Ticket"}
        description={selected ? `${categoryLabel(selected.category)} · ${selected.status}` : undefined}
        onClose={() => {
          setSelected(null);
          setReply("");
        }}
        scrollable
      >
        {selected ? (
          <div className="mt-2 flex flex-col gap-3">
            <Thread ticket={selected} timezone={timezone} dateFormat={dateFormat} />
            {selected.status === "resolved" ? (
              <p className="text-xs text-muted-foreground">Resolved. Open a new ticket if you still need help.</p>
            ) : (
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  sendReply.mutate();
                }}
              >
                <textarea
                  className={cn(textareaClass, "min-h-20 py-2 text-sm")}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Reply to the platform team"
                  required
                  minLength={2}
                  maxLength={2000}
                />
                {sendReply.error instanceof ApiError ? (
                  <p className="text-xs text-destructive">{sendReply.error.message}</p>
                ) : null}
                <div className="flex justify-end">
                  <Button type="submit" disabled={sendReply.isPending || reply.trim().length < 2} className="gap-1.5">
                    <MessageSquare className="size-3.5" />
                    {sendReply.isPending ? "Sending…" : "Reply"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        ) : null}
      </Modal>
    </Page>
  );
}

function Thread({
  ticket,
  timezone,
  dateFormat,
}: {
  ticket: SupportTicket;
  timezone: string;
  dateFormat: "DD/MM/YYYY";
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <Bubble
        name={ticket.createdByName}
        when={formatWhen(ticket.createdAt, timezone, dateFormat)}
        body={ticket.body}
        mine
      />
      {ticket.replies.map((item) => (
        <Bubble
          key={item.id}
          name={item.authorName}
          when={formatWhen(item.createdAt, timezone, dateFormat)}
          body={item.body}
          mine={item.authorRole !== "superadmin"}
        />
      ))}
    </div>
  );
}

function Bubble({ name, when, body, mine }: { name: string; when: string; body: string; mine: boolean }) {
  return (
    <div className={cn("rounded-xl border px-3 py-2.5", mine ? "border-border bg-muted/40" : "border-primary/20 bg-primary/5")}>
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="font-semibold text-foreground">{name}</span>
        <span className="tabular-nums">{when}</span>
      </div>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-snug">{body}</p>
    </div>
  );
}

function StatusPill({ status }: { status: SupportStatus }) {
  const tone =
    status === "open"
      ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20"
      : status === "waiting"
        ? "bg-primary/10 text-primary border border-primary/20"
        : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20";
  return (
    <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", tone)}>
      {status}
    </span>
  );
}

function categoryLabel(category: SupportCategory) {
  return categories.find((item) => item.id === category)?.label ?? category;
}

function formatWhen(iso: string, timezone: string, dateFormat: "DD/MM/YYYY") {
  const today = getClinicToday(timezone);
  const day = iso.slice(0, 10);
  const time = formatClinicLiveTime(new Date(iso), timezone);
  if (day === today) return time;
  return `${formatClinicLiveDate(new Date(iso), timezone, dateFormat)} · ${time}`;
}
