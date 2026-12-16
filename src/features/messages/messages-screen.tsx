"use client";

import { useClinicNow } from "@/lib/clinic-clock";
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
import { Check, CheckCheck, Crown, Send, Clock3, Hourglass, MessagesSquare, MailOpen } from "lucide-react";
import { ChatList, type ChatFilter } from "./chat-list";
import { ChatThread } from "./chat-thread";
import { groupChats, medianReply, isInbound } from "./chats";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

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

  const now = useClinicNow();
  const chats = useMemo(() => groupChats(messages.data ?? [], now.getTime()), [messages.data, now]);
  const [opening, setOpening] = useState<{key:string; count:number} | null>(null);
  const [seen, setSeen] = useState<Record<string, string>>({});
  const unread = useMemo(() => {
    const result = new Map<string, number>();
    for (const chat of chats) {
      let count = 0;
      for (const m of chat.messages) {
        if (m.id === seen[chat.key] || (m.author === "desk" && m.status !== "failed")) count = 0;
        else if (isInbound(m)) count++;
      }
      result.set(chat.key,count);
    }
    return result;
  }, [chats,seen]);
  const counts = useMemo(
    () => ({
      all: chats.length,
      unread: chats.filter(c=>unread.get(c.key)).length,
      open: chats.filter(chat => chat.canReply).length,
      closed: chats.filter(chat => !chat.canReply).length,
      urgent: chats.filter((chat) => chat.urgent).length,
      needs: chats.filter((chat) => chat.needsReply).length,
      failed: chats.filter((chat) => chat.failed > 0).length,
    }),
    [chats,unread],
  );
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats.filter((chat) => {
      if (filter === "unread" && !unread.get(chat.key)) return false;
      if (filter === "open" && !chat.canReply) return false;
      if (filter === "closed" && chat.canReply) return false;
      if (filter === "urgent" && !chat.urgent) return false;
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
  }, [chats, filter, search, unread]);
  const firstKey = shown[0]?.key;
  useEffect(() => {
    if (!firstKey || selected !== null || !window.matchMedia("(min-width: 768px)").matches) return;
    const timer = requestAnimationFrame(() => setSelected(current=>current ?? firstKey));
    return () => cancelAnimationFrame(timer);
  }, [firstKey,selected]);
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
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center-safe overflow-y-auto [&>*]:shrink-0 rounded-xl border border-border bg-card px-4 py-6 text-center">
          <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-[#25D366]/12 text-[#25D366]">
            <WhatsAppIcon className="size-6" />
          </span>
          <h2 className="font-display text-lg font-semibold tracking-tight">WhatsApp chats are on Pro and Enterprise</h2>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
            See every message the clinic sent, what patients replied, and which ones did not reach them. Starter
            still sends booking and turn alerts from the shared number.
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
    <Page className="crm-desk h-full max-h-full min-h-0 overflow-hidden">
      <header className={cn("mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2 px-1 pt-1", active && "hidden md:flex")}>
        <h1 className="text-[26px] font-bold tracking-tight">Inbox</h1>
        <div className="grid w-full grid-cols-4 gap-1 sm:w-auto sm:gap-2">
          {([["unread","Unread",MailOpen],["needs","Waiting on us",Hourglass],["median","Median reply",Clock3],["open","Open",MessagesSquare]] as const).map(([key,title,Icon]) => {
            const content = <>
              <strong className="block text-base leading-5 tabular-nums sm:text-lg">{messages.isPending || messages.isError ? "–" : key==="median" ? medianReply(chats) : counts[key]}</strong>
              <span className="mt-1 flex items-center justify-center gap-1 text-[10px] font-medium leading-3 text-muted-foreground sm:text-xs"><Icon className={cn("hidden size-3 sm:block",key==="needs" ? "text-amber-600" : "text-primary")} />{title}</span>
            </>;
            const style="rounded-xl border border-border/60 bg-card px-1 py-2 text-center shadow-xs aria-pressed:border-primary/50 sm:min-w-24 sm:px-3 lg:min-w-28";
            return key==="median" ? <div key={key} className={style} title="Median time to a staff reply in the loaded chats">{content}</div> :
              <button type="button" key={key} title={key==="unread"?"Patient messages since opening the chat or a staff reply in this view":key==="open"?"Chats with an active reply window":title} aria-pressed={filter===key} onClick={()=>{setFilter(filter===key?"all":key);setSearch("")}} className={style}>{content}</button>;
          })}
        </div>
      </header>
      {messages.isError && <button className="rounded-xl bg-card p-2 text-sm text-destructive" onClick={()=>void messages.refetch()}>Could not refresh messages. Retry</button>}
      <div className="flex min-h-0 flex-1 gap-3 overflow-hidden">
        <aside
          className={cn(
            "min-h-0 w-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-xs md:flex md:shrink-0 md:w-[265px] lg:w-[310px] xl:w-[340px]",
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
              unread={unread}
              onSelect={key=>{
                const last=chats.find(c=>c.key===key)?.last;
                setOpening({key,count:unread.get(key) ?? 0});
                if(last) setSeen(old=>({...old,[key]:last.id}));
                setSelected(key);
              }}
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
        <section className={cn("min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-xs", active ? "flex" : "hidden md:flex")}>
          {active ? (
            <ChatThread unreadCount={opening?.key === active.key ? opening.count : (unread.get(active.key) ?? 0)} key={active.key} now={now.getTime()} chat={active} onBack={() => setSelected(null)} dayLabel={dayLabel} timeLabel={timeLabel} onSent={refresh} />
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
        description="Only on this computer. Sends a pretend patient message to the bot and shows its answer."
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
            {simulate.isPending ? "Sending…" : "Send to bot"}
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




