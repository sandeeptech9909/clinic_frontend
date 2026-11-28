"use client";

import { aiAddonQuery, setAiEnabled } from "@/api/ai/ai.api";
import { ApiError } from "@/api/client";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { Switch } from "@/features/team/access-editor";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CalendarCheck, CircleAlert, Coins, FlaskConical, Inbox, MessageCircleOff, Siren, Sparkles, Stethoscope } from "lucide-react";

const OUTCOME_LABEL: Record<string, string> = {
  book: "Booking",
  status: "Visit status",
  cancel: "Cancel",
  change: "Change date",
  timings: "Timings",
  fees: "Fees",
  location: "Address",
  medical: "Health question → book",
  emergency: "Possible emergency",
  greeting: "Greeting",
  other: "Not about the clinic (no reply)",
  error: "AI unavailable (refunded)",
};

const REASON: Record<string, string> = {
  no_subscription: "The AI add-on is not active for this clinic. Ask ClinicTurn to start it.",
  expired: "The AI add-on has ended. Renew it to switch AI back on.",
  no_credits: "No AI credits left. Add credits to switch AI back on.",
  off: "AI is switched off. Patients get the usual WhatsApp menu.",
  not_configured: "AI is not set up on the ClinicTurn server yet.",
  unavailable: "AI is paused on ClinicTurn's side for now. Patients get the usual WhatsApp menu and no credits are used.",
};

const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/**
 * The AI assistant: a separate add-on the owner switches on. It runs only while the subscription
 * lasts and credits remain, and stops by itself when either runs out.
 */
export function AiCard() {
  const queryClient = useQueryClient();
  const ai = useQuery(aiAddonQuery);
  const toggle = useMutation({
    mutationFn: setAiEnabled,
    onSuccess: async (next) => {
      queryClient.setQueryData(aiAddonQuery.queryKey, next);
      toast.success(next.enabled ? "AI assistant is on." : "AI assistant is off.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not change the AI assistant"),
  });

  if (ai.isPending) return <Skeleton className="h-72 rounded-2xl" />;
  if (ai.isError) return <p className="rounded-xl bg-destructive/8 px-4 py-3 text-[13px] text-destructive">Could not load the AI add-on.</p>;
  const data = ai.data;
  const live = Boolean(data.activeUntil && Date.parse(data.activeUntil) > Date.now());
  const canSwitchOn = live && data.credits > 0 && data.serverReady;
  const outcomes = Object.entries(data.last30Days.byOutcome).sort((a, b) => b[1] - a[1]);
  const most = Math.max(1, ...outcomes.map(([, count]) => count));

  return (
    <div className="space-y-4">
      {/* Status and the switch */}
      <div className="grid gap-px overflow-hidden rounded-2xl bg-border/60 ring-1 ring-border/60 sm:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] [&>*]:bg-card">
        <div className="flex items-center gap-3 px-4 py-3.5">
          <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", data.ready ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
            <Sparkles className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-semibold">AI assistant {data.ready ? <span className="text-success">· On</span> : <span className="text-muted-foreground">· Off</span>}</p>
            <p className="text-[12px] text-muted-foreground">{data.ready ? "Answering patients on WhatsApp" : (REASON[data.reason ?? "off"] ?? "")}</p>
          </div>
          <Switch
            checked={data.enabled && live}
            label="AI assistant"
            onChange={(next) => {
              if (next && !canSwitchOn) {
                toast.error(REASON[!live ? (data.activeUntil ? "expired" : "no_subscription") : data.credits <= 0 ? "no_credits" : data.reason === "unavailable" ? "unavailable" : "not_configured"]);
                return;
              }
              toggle.mutate(next);
            }}
          />
        </div>
        <Fig label="Subscription" value={data.activeUntil ? (live ? `Till ${date(data.activeUntil)}` : "Ended") : "Not active"} tone={live ? "good" : "warn"} />
        <Fig label="Credits left" value={data.credits.toLocaleString("en-IN")} tone={data.credits > 50 ? undefined : "warn"} />
        <Fig label="Used, last 30 days" value={`${data.last30Days.credits.toLocaleString("en-IN")} credits`} note={`${data.last30Days.calls} AI calls`} />
      </div>

      {/* How it behaves */}
      <div className="rounded-2xl border border-border/70 p-4">
        <p className="text-[14px] font-semibold">How the WhatsApp AI answers</p>
        <p className="text-[12px] text-muted-foreground">AI only works out what a message wants. Every reply is the clinic&apos;s own fixed message, so it never gives medical advice or chats on.</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {[
            { icon: CalendarCheck, title: "Bookings, timings, fees, address", text: "Understood in Hindi, Gujarati, English or Hinglish and answered from your clinic's details." },
            { icon: Stethoscope, title: "Health questions", text: "“Please book an appointment” with a Book button. Never advice, medicine or doses. Once a day per patient." },
            { icon: Siren, title: "Possible emergency", text: "Told to call 108 or go to the nearest hospital, with your clinic number. The desk gets an alert." },
            { icon: MessageCircleOff, title: "Chit-chat or spam", text: "No reply, so the chat does not run on and no credits are wasted." },
            { icon: Ban, title: `At most ${data.limits.messagesPerPatientPerDay} AI looks per patient a day`, text: "After that the bot stays quiet for that patient until tomorrow." },
            { icon: Inbox, title: "Inbox sorted for the desk", text: "Messages a person must read get a label (urgent, report, billing…) and a one-line summary. Urgent ones come first." },
            { icon: FlaskConical, title: "Lab reports read into values", text: "Add a report PDF or photo on the patient's file; values come out with high and low marked. The file is always kept." },
            { icon: Coins, title: "Stops on its own", text: "When the subscription ends or credits run out, AI goes off and patients get the usual menu." },
          ].map((row) => (
            <li key={row.title} className="flex gap-2.5 rounded-xl bg-muted/40 px-3 py-2.5">
              <row.icon className="mt-0.5 size-4 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block text-[12.5px] font-semibold">{row.title}</span>
                <span className="block text-[11.5px] leading-snug text-muted-foreground">{row.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-border/70 p-4">
          <p className="text-[14px] font-semibold">What patients asked, last 30 days</p>
          {outcomes.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-muted-foreground">Nothing yet.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {outcomes.map(([key, count]) => (
                <li key={key}>
                  <div className="flex justify-between text-[12px]">
                    <span className="text-foreground/85">{OUTCOME_LABEL[key] ?? key}</span>
                    <span className="font-semibold tabular-nums">{count}</span>
                  </div>
                  <span className="mt-1 block h-1.5 rounded-full bg-muted">
                    <span className={cn("block h-full rounded-full", key === "emergency" ? "bg-destructive" : key === "other" || key === "error" ? "bg-muted-foreground/40" : "bg-primary")} style={{ width: `${Math.max(4, (count / most) * 100)}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-2xl border border-border/70 p-4">
          <p className="text-[14px] font-semibold">Credits per use</p>
          <ul className="mt-3 divide-y divide-border/60 text-[12.5px]">
            {[
              ["frontDesk", "WhatsApp message understood", true],
              ["voiceRx", "Voice prescription", false],
              ["inboxTriage", "WhatsApp inbox message labelled", true],
              ["reportRead", "Lab report read", true],
              ["registerScan", "Paper register page imported", false],
            ].map(([key, label, live]) => (
              <li key={String(key)} className="flex items-center justify-between py-1.5">
                <span className="text-foreground/85">
                  {label}
                  {!live ? <span className="ml-1.5 rounded bg-muted px-1 py-px text-[10px] font-medium text-muted-foreground">Coming soon</span> : null}
                </span>
                <span className="font-semibold tabular-nums">{data.costs[String(key)] ?? "—"}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 flex items-start gap-1.5 text-[11.5px] text-muted-foreground">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
            Patient messages are sent to the AI provider only to sort them. They are not stored with the usage.
          </p>
        </div>
      </div>
    </div>
  );
}

function Fig({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "good" | "warn" }) {
  return (
    <div className="min-w-0 px-4 py-3.5">
      <p className="text-[11.5px] text-muted-foreground">{label}</p>
      <p className={cn("mt-0.5 truncate text-[16px] font-semibold tabular-nums", tone === "good" ? "text-success" : tone === "warn" ? "text-warning" : "text-foreground")}>{value}</p>
      {note ? <p className="text-[11px] text-muted-foreground">{note}</p> : null}
    </div>
  );
}
