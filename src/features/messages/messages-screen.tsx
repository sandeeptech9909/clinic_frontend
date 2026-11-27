"use client";

import { Input, labelClass } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { messagesQuery, simulateMessage } from "@/api/messages/messages.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { formatClinicLiveDate, formatClinicLiveTime, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCheck, Crown, Send } from "lucide-react";
import { ChatList, type ChatFilter } from "./chat-list";
import { ChatThread } from "./chat-thread";
import { groupChats } from "./chats";
import { WhatsAppLineBar } from "./whatsapp-line-bar";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

export function MessagesScreen() {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const allowed = clinic?.allowDedicatedWhatsApp === true;
  const canUpgrade = session.data?.role === "owner";
  const messages = useQuery({ ...messagesQuery, enabled: allowed });
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ChatFilter>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [phone, setPhone] = useState("919800000010");
  const [text, setText] = useState("BOOK city-clinic");
  const [reply, setReply] = useState("");
  const [open, setOpen] = useState(false);
  const isLocal = useSyncExternalStore(emptySubscribe, () => isLocalhost(), () => false);

  const timezone = clinic?.timezone || "Asia/Kolkata";
  const dateFormat = clinic?.dateFormat || "DD/MM/YYYY";
  const slug = clinic?.slug ?? "city-clinic";
  const refresh = () => queryClient.invalidateQueries({ queryKey: messagesQuery.queryKey });

  const simulate = useMutation({
    mutationFn: () => simulateMessage(phone, text),
    onSuccess: async (result) => {
      setReply(result.reply);
      await refresh();
    },
    onError: (reason) => setReply(reason instanceof ApiError ? reason.message : "Send failed"),
  });

  const chats = useMemo(() => groupChats(messages.data ?? []), [messages.data]);
  const counts = useMemo(
    () => ({ all: chats.length, needs: chats.filter((chat) => chat.needsReply).length, failed: chats.filter((chat) => chat.failed > 0).length }),
    [chats],
  );
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats.filter((chat) => {
      if (filter === "needs" && !chat.needsReply) return false;
      if (filter === "failed" && chat.failed === 0) return false;
      if (!q) return true;
      return (
        chat.name.toLowerCase().includes(q) ||
        (chat.phone ?? "").toLowerCase().includes(q) ||
        (chat.tokenNo != null && String(chat.tokenNo) === q.replace(/^#/, "")) ||
        chat.messages.some((message) => message.text.toLowerCase().includes(q))
      );
    });
  }, [chats, filter, search]);
  const active = chats.find((chat) => chat.key === selected) ?? null;

  const when = (iso: string) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    if (getClinicToday(timezone, date) === getClinicToday(timezone)) return formatClinicLiveTime(date, timezone);
    if (getClinicToday(timezone, date) === getClinicToday(timezone, new Date(Date.now() - 86_400_000))) return "Yesterday";
    return formatClinicLiveDate(date, timezone, dateFormat);
  };
  const dayLabel = (iso: string) => {
    const date = new Date(iso);
    const day = getClinicToday(timezone, date);
    if (day === getClinicToday(timezone)) return "Today";
    if (day === getClinicToday(timezone, new Date(Date.now() - 86_400_000))) return "Yesterday";
    return formatClinicLiveDate(date, timezone, dateFormat);
  };
  const timeLabel = (iso: string) => formatClinicLiveTime(new Date(iso), timezone);

  if (!allowed) {
    return (
      <Page className="h-full max-h-full min-h-0 overflow-hidden">
        <h1 className="sr-only">WhatsApp messages</h1>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-16 text-center">
          <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-[#25D366]/12 text-[#25D366]">
            <WhatsAppIcon className="size-6" />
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
      <WhatsAppLineBar
        configured={clinic?.whatsappChannelType === "dedicated"}
        live={clinic?.whatsappOwnLineLive === true}
        sharedDigits={clinic?.bookingWhatsAppPhone}
        ownDigits={clinic?.whatsappDisplayPhone}
        isOwner={canUpgrade}
      />
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-card">
        <aside
          className={cn(
            "min-h-0 w-full flex-col border-border lg:flex lg:w-[340px] lg:shrink-0 lg:border-r xl:w-[380px]",
            active ? "hidden" : "flex",
          )}
        >
          {messages.isPending ? (
            <div className="flex flex-col gap-1 p-3">
              {[0, 1, 2, 3, 4, 5, 6].map((row) => (
                <div key={row} className="flex items-center gap-3 px-1 py-2">
                  <Skeleton className="size-11 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-36 max-w-full" />
                    <Skeleton className="h-3 w-52 max-w-[80%]" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <ChatList
              chats={shown}
              selected={selected}
              onSelect={setSelected}
              search={search}
              onSearch={setSearch}
              filter={filter}
              onFilter={setFilter}
              counts={counts}
              when={when}
              action={
                isLocal ? (
                  <Button size="sm" type="button" variant="outline" onClick={() => setOpen(true)}>
                    Test bot
                  </Button>
                ) : undefined
              }
            />
          )}
        </aside>
        <section className={cn("min-h-0 min-w-0 flex-1 flex-col", active ? "flex" : "hidden lg:flex")}>
          {active ? (
            <ChatThread chat={active} onBack={() => setSelected(null)} dayLabel={dayLabel} timeLabel={timeLabel} onSent={refresh} />
          ) : (
            <div className="chat-wallpaper flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
              <span className="grid size-16 place-items-center rounded-full bg-card text-[#25D366] shadow-card">
                <WhatsAppIcon className="size-8" />
              </span>
              <div>
                <p className="font-display text-lg font-semibold">WhatsApp chats</p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                  Pick a patient to see every message the clinic sent, the buttons they saw, and what they replied.
                </p>
              </div>
              <p className="flex items-center gap-3 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1"><Check className="size-3.5" />Sent</span>
                <span className="inline-flex items-center gap-1"><CheckCheck className="size-3.5" />Delivered</span>
                <span className="inline-flex items-center gap-1"><CheckCheck className="size-3.5 text-sky-500" />Read</span>
              </p>
            </div>
          )}
        </section>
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
          <label className={labelClass}>
            Patient number
            <Input
              className="font-mono"
              placeholder="919800000010"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              required
            />
          </label>
          <label className={labelClass}>
            Command
            <Input
              className="font-mono"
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



function isLocalhost() {
  return window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
}




