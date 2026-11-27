"use client";

import { Input, labelClass } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { createCreditPaymentLink, creditsQuery, saveMetaFunds, type CreditPackId, type CreditSummary } from "@/api/settings/settings.api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatClinicInstantDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowUpRight, BadgeCheck, Coins, History } from "lucide-react";
import { useMemo, useState } from "react";

const n = (value: number) => value.toLocaleString("en-IN");
const MANUAL_MIN = 500;
const MANUAL_MAX = 100_000;
const MANUAL_STEP = 100;

function monthLabel(month: string) {
  const [year, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(year ?? 2026, (m ?? 1) - 1, 1)),
  );
}

type BuyTarget = CreditPackId | `manual:${number}`;

export function CreditsCard() {
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const timeZone = session.data?.clinic?.timezone || "Asia/Kolkata";
  const credits = useQuery({ ...creditsQuery, enabled: isOwner });
  const buy = useMutation({
    mutationFn: (input: { packId: CreditPackId } | { credits: number }) => createCreditPaymentLink(input),
    onSuccess: ({ url }) => {
      window.location.assign(url);
    },
  });
  if (!isOwner) return null;

  const buying: BuyTarget | null = buy.isPending
    ? buy.variables && "packId" in buy.variables
      ? buy.variables.packId
      : buy.variables && "credits" in buy.variables
        ? `manual:${buy.variables.credits}`
        : null
    : null;

  return (
    <section
      id="whatsapp-credits"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card"
    >
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground sm:text-[17px]">
            <Coins className="size-4 text-primary" />
            WhatsApp credits
          </h2>
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground sm:text-[13px]">
            Plan credits reset every month. Bought credits never expire. Packs or manual top-up (manual is priced a bit higher).
          </p>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
        {credits.isPending ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
          </div>
        ) : credits.isError ? (
          <p className="text-xs text-destructive">
            {credits.error instanceof ApiError ? credits.error.message : "Could not load credits."}
          </p>
        ) : (
          <CreditBody
            data={credits.data}
            buying={buying}
            timeZone={timeZone}
            onBuyPack={(id) => buy.mutate({ packId: id })}
            onBuyManual={(creditsCount) => buy.mutate({ credits: creditsCount })}
          />
        )}

        {buy.error ? (
          <p className="text-xs text-destructive">
            {buy.error instanceof ApiError ? buy.error.message : "The payment page could not be opened."}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function CreditBody({
  data,
  buying,
  timeZone,
  onBuyPack,
  onBuyManual,
}: {
  data: CreditSummary;
  buying: BuyTarget | null;
  timeZone: string;
  onBuyPack: (id: CreditPackId) => void;
  onBuyManual: (credits: number) => void;
}) {
  const [manualCredits, setManualCredits] = useState("1000");
  const rate = data.manualRateInr ?? 0.35;
  const manualQty = useMemo(() => {
    const raw = Number.parseInt(manualCredits.replace(/\D/g, ""), 10);
    if (!Number.isFinite(raw)) return null;
    return raw;
  }, [manualCredits]);
  const manualOk =
    manualQty != null &&
    manualQty >= MANUAL_MIN &&
    manualQty <= MANUAL_MAX &&
    manualQty % MANUAL_STEP === 0;
  const manualPrice = manualOk && manualQty != null ? Math.ceil(manualQty * rate) : null;

  const usedShare = data.allowance > 0 ? Math.min(1, data.used / data.allowance) : 1;
  const tone = data.ownNumber ? "primary" : data.available === 0 ? "destructive" : data.planLeft <= data.allowance * 0.2 && data.extra === 0 ? "warning" : "primary";
  const bar = { primary: "bg-primary", warning: "bg-warning", destructive: "bg-destructive" }[tone];

  return (
    <>
      {data.ownNumber ? <MetaFundsPanel data={data} /> : null}
      <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Left to send</p>
            <p className="text-[30px] font-bold leading-none tracking-[-0.04em] tabular-nums">{n(data.available)}</p>
          </div>
          <p className="text-right text-xs text-muted-foreground">{monthLabel(data.month)}</p>
        </div>
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-border/70"
          role="progressbar"
          aria-label="Monthly credits used"
          aria-valuemin={0}
          aria-valuemax={data.allowance}
          aria-valuenow={Math.min(data.used, data.allowance)}
        >
          <div className={cn("h-full rounded-full transition-[width] duration-500", bar)} style={{ width: `${usedShare * 100}%` }} />
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Stat label="Plan this month" value={`${n(Math.min(data.used, data.allowance))} / ${n(data.allowance)}`} />
          <Stat label="Bought, left" value={n(data.extra)} />
          <Stat label="Not sent" value={n(data.blocked)} warn={data.blocked > 0} />
        </dl>
      </div>

      {data.available === 0 ? (
        <p className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/8 px-3 py-2.5 text-xs font-medium text-destructive">
          <AlertTriangle className="mt-px size-3.5 shrink-0" />
          Credits are used up, so reminders and other automatic messages are paused. Buy credits below to restart them
          now, or wait for next month.
        </p>
      ) : null}

      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Buy a pack</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {data.packs.map((pack) => (
            <div key={pack.id} className="flex flex-col gap-2 rounded-xl border border-border/80 p-3">
              <p className="text-sm font-bold tabular-nums">{n(pack.credits)} credits</p>
              <p className="text-xs text-muted-foreground">
                ₹{n(pack.priceInr)} · ₹{(pack.priceInr / pack.credits).toFixed(2)} each
              </p>
              {data.onlinePaymentAvailable ? (
                <Button type="button" size="sm" disabled={buying != null} onClick={() => onBuyPack(pack.id)}>
                  {buying === pack.id ? "Opening…" : "Buy pack"}
                  <ArrowUpRight className="size-3.5" />
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Manual top-up</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Enter any amount ({n(MANUAL_MIN)}–{n(MANUAL_MAX)}, steps of {MANUAL_STEP}). Manual rate ₹{rate.toFixed(2)} per
          credit — a bit higher than bulk packs.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className={cn(labelClass, "min-w-0 flex-1")}>
            Credits
            <Input
              className="font-mono"
              inputMode="numeric"
              value={manualCredits}
              onChange={(e) => setManualCredits(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="1000"
            />
          </label>
          <div className="min-w-[7rem] rounded-xl border border-border/70 bg-card px-3 py-2 text-center">
            <p className="text-[10px] font-medium text-muted-foreground">You pay</p>
            <p className="text-sm font-bold tabular-nums text-foreground">
              {manualPrice != null ? `₹${n(manualPrice)}` : "—"}
            </p>
          </div>
          {data.onlinePaymentAvailable ? (
            <Button
              type="button"
              size="sm"
              className="sm:mb-0.5"
              disabled={buying != null || !manualOk || manualQty == null}
              onClick={() => manualQty != null && onBuyManual(manualQty)}
            >
              {buying?.startsWith("manual:") ? "Opening…" : "Pay & add"}
              <ArrowUpRight className="size-3.5" />
            </Button>
          ) : null}
        </div>
        {manualCredits && !manualOk ? (
          <p className="mt-2 text-[11px] text-warning">
            Use a whole number from {n(MANUAL_MIN)} to {n(MANUAL_MAX)} in steps of {MANUAL_STEP}.
          </p>
        ) : null}
      </div>

      {!data.onlinePaymentAvailable ? (
        <p className="text-xs text-muted-foreground">
          Online payment is not switched on yet. Message ClinicTurn support and we will add credits for you.
        </p>
      ) : null}

      {data.ledger.length > 0 ? (
        <details className="group rounded-xl border border-border/80">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-xs font-semibold text-foreground [&::-webkit-details-marker]:hidden">
            <History className="size-3.5 text-muted-foreground" />
            Credit history
            <span className="ml-auto text-muted-foreground group-open:hidden">Show</span>
            <span className="ml-auto hidden text-muted-foreground group-open:inline">Hide</span>
          </summary>
          <ul className="divide-y divide-border/70 border-t border-border/70">
            {data.ledger.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                <span className="min-w-0">
                  <span className="block font-medium text-foreground">
                    {row.kind === "purchase" ? "Bought" : row.kind === "grant" ? "Added by ClinicTurn" : "Correction"}
                    {row.amountInr ? ` · ₹${n(row.amountInr)}` : ""}
                  </span>
                  <span className="block truncate text-muted-foreground">
                    {formatClinicInstantDate(row.createdAt, timeZone)}
                    {row.note ? ` · ${row.note}` : ""}
                  </span>
                </span>
                <span className={cn("shrink-0 font-bold tabular-nums", row.credits > 0 ? "text-success" : "text-destructive")}>
                  {row.credits > 0 ? "+" : ""}
                  {n(row.credits)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

function Stat({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-lg bg-card px-2 py-2">
      <dt className="text-[10.5px] font-medium text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 text-[13px] font-bold tabular-nums", warn ? "text-warning" : "text-foreground")}>{value}</dd>
    </div>
  );
}

/**
 * Own WhatsApp number (live): Meta bills the clinic. Meta does not tell us the balance, so the owner
 * notes what they added and we estimate what the messages since have cost, warning at ₹100 and ₹10.
 */
function MetaFundsPanel({ data }: { data: CreditSummary }) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const funds = data.metaFunds ?? null;
  const alerts = data.metaAlerts ?? { firstInr: 100, lastInr: 10 };
  const save = useMutation({
    mutationFn: (rupeesAdded: number) => saveMetaFunds(rupeesAdded),
    onSuccess: (next) => {
      queryClient.setQueryData(creditsQuery.queryKey, next);
      setAmount("");
    },
  });
  const left = funds?.leftInr ?? null;
  const tone = funds?.blockedAt || (left !== null && left <= alerts.lastInr) ? "destructive" : left !== null && left <= alerts.firstInr ? "warning" : "primary";
  const added = Number.parseInt(amount.replace(/\D/g, ""), 10);

  return (
    <div
      className={cn(
        "rounded-xl border p-3.5 text-[13px] leading-relaxed",
        tone === "destructive" ? "border-destructive/40 bg-destructive/5" : tone === "warning" ? "border-warning/40 bg-warning/10" : "border-primary/30 bg-primary/5",
      )}
    >
      <p className="flex items-center gap-1.5 font-semibold text-foreground">
        <BadgeCheck className="size-4 text-primary" />
        Messages go from your own WhatsApp number
      </p>
      <p className="mt-1 text-muted-foreground">
        Meta bills your WhatsApp Business account, so ClinicTurn credits are not used. Keep money in Meta (Business Settings → WhatsApp →
        Payments) so patients keep getting messages.
      </p>
      {funds?.blockedAt ? (
        <p className="mt-2 font-semibold text-destructive">
          Meta stopped your messages for a payment problem. Add money or fix the payment method and tax details in Meta, then note it below.
        </p>
      ) : null}
      {funds ? (
        <div className="mt-2.5 flex flex-wrap items-end justify-between gap-2 rounded-lg bg-background/70 px-3 py-2">
          <div>
            <p className="text-[11px] text-muted-foreground">Meta balance (estimate)</p>
            <p className="text-xl font-bold tabular-nums">₹{(left ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}</p>
          </div>
          <p className="text-right text-[11px] text-muted-foreground">
            ₹{funds.addedInr.toLocaleString("en-IN")} added · ₹{funds.spentInr.toLocaleString("en-IN", { maximumFractionDigits: 0 })} spent
            <br />
            Warnings at ₹{alerts.firstInr} and ₹{alerts.lastInr}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-[12px] text-muted-foreground">
          Note how much you added in Meta and we will warn you by email and here when about ₹{alerts.firstInr}, then ₹{alerts.lastInr}, is left.
        </p>
      )}
      <form
        className="mt-2.5 flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (added > 0) save.mutate(added);
        }}
      >
        <label className="sr-only" htmlFor="meta-funds">Rupees added in Meta</label>
        <Input
          id="meta-funds"
          inputMode="numeric"
          className="h-8 w-36 text-sm"
          placeholder="₹ added in Meta"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
        <Button type="submit" size="sm" className="h-8 text-xs" disabled={!(added > 0) || save.isPending}>
          {save.isPending ? "Saving…" : "I added money in Meta"}
        </Button>
      </form>
      {save.error ? <p className="mt-1 text-xs text-destructive">{save.error instanceof ApiError ? save.error.message : "Could not save."}</p> : null}
    </div>
  );
}
