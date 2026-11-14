"use client";

import { checkWhatsAppConnection, type WhatsAppCheck } from "@/api/settings/settings.api";
import { ApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { BadgeCheck, CheckCircle2, ExternalLink, Lock, ShieldCheck, Sparkles, XCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

const QUALITY_TONE: Record<string, string> = {
  GREEN: "text-success",
  YELLOW: "text-warning",
  RED: "text-destructive",
};

/**
 * The clinic's own WhatsApp Business number, set up step by step. Enterprise only; a Pro clinic
 * that connected one before keeps editing it. "Check connection" asks Meta before anything is saved.
 */
export function OwnWhatsAppSetup({
  allowed,
  connected,
  slug,
  displayPhone,
  phoneNumberId,
  onDisplayPhone,
  onPhoneNumberId,
  onShowPlans,
}: {
  allowed: boolean;
  connected: boolean;
  slug: string;
  displayPhone: string;
  phoneNumberId: string;
  onDisplayPhone: (value: string) => void;
  onPhoneNumberId: (value: string) => void;
  onShowPlans: () => void;
}) {
  const [result, setResult] = useState<WhatsAppCheck | null>(null);
  const check = useMutation({
    mutationFn: () => checkWhatsAppConnection(phoneNumberId.trim()),
    onSuccess: setResult,
    onError: (reason) =>
      setResult({
        ok: false,
        message: reason instanceof ApiError ? reason.message : "The check did not run. Try again.",
        displayPhone: null,
        verifiedName: null,
        nameStatus: null,
        qualityRating: null,
      }),
  });

  if (!allowed && !connected) {
    return (
      <div className="rounded-2xl border border-purple-500/25 bg-purple-500/[0.04] p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-purple-500/10 text-purple-700 dark:text-purple-300">
            <Sparkles className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
              Your clinic&apos;s own WhatsApp number
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-300">
                <Lock className="size-2.5" /> Enterprise
              </span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Today patients book on the ClinicTurn line with <code className="font-mono font-semibold text-foreground">BOOK {slug}</code>. With
              Enterprise, they chat with your clinic&apos;s own verified name and number, with no code to type.
            </p>
            <Button type="button" size="sm" variant="outline" className="mt-3 text-xs" onClick={onShowPlans}>
              See Enterprise
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const steps = [
    {
      title: "Get a number ready",
      body: (
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          <li>A mobile or landline that is not on the WhatsApp or WhatsApp Business app (remove it there first).</li>
          <li>A Meta Business account for the clinic, with business verification done.</li>
        </ul>
      ),
    },
    {
      title: "Add the number in Meta and share it with ClinicTurn",
      body: (
        <p className="mt-1">
          In{" "}
          <a className="font-semibold text-primary underline-offset-2 hover:underline" href="https://business.facebook.com/wa/manage/home/" target="_blank" rel="noreferrer">
            WhatsApp Manager <ExternalLink className="inline size-3" />
          </a>
          , add the number and verify it by SMS or call. Then in Business Settings → WhatsApp accounts → Partners, add ClinicTurn.{" "}
          <Link className="font-semibold text-primary underline-offset-2 hover:underline" href="/app/support">
            Ask support for our partner ID
          </Link>
          .
        </p>
      ),
    },
    {
      title: "Enter the number and check the connection",
      body: (
        <div className="mt-2 flex flex-col gap-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="label text-[11px]">
              WhatsApp number shown to patients
              <input
                className="field font-mono text-xs"
                placeholder="+91 98765 43210"
                inputMode="tel"
                value={displayPhone}
                onChange={(event) => onDisplayPhone(event.target.value)}
              />
            </label>
            <label className="label text-[11px]">
              Phone Number ID (WhatsApp Manager → API setup)
              <input
                className="field font-mono text-xs"
                placeholder="e.g. 109876543210123"
                inputMode="numeric"
                value={phoneNumberId}
                onChange={(event) => {
                  setResult(null);
                  onPhoneNumberId(event.target.value.replace(/\D/g, ""));
                }}
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-xs"
              disabled={!phoneNumberId.trim()}
              loading={check.isPending}
              onClick={() => check.mutate()}
            >
              <ShieldCheck className="mr-1 size-3.5" /> Check connection
            </Button>
            {result ? (
              <span className={cn("inline-flex items-center gap-1 text-xs font-medium", result.ok ? "text-success" : "text-destructive")} role="status">
                {result.ok ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
                {result.message}
              </span>
            ) : null}
          </div>
          {result?.verifiedName ? (
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-border/80 bg-card p-3 text-xs sm:grid-cols-3">
              <p>
                <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Name on chats</span>
                <span className="inline-flex items-center gap-1 font-semibold">
                  {result.verifiedName} <BadgeCheck className="size-3.5 text-success" />
                </span>
              </p>
              <p>
                <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Number</span>
                <span className="font-mono font-semibold">{result.displayPhone ?? "—"}</span>
              </p>
              <p>
                <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">Quality</span>
                <span className={cn("font-semibold", QUALITY_TONE[result.qualityRating ?? ""] ?? "text-foreground")}>{result.qualityRating ?? "—"}</span>
              </p>
            </div>
          ) : null}
        </div>
      ),
    },
    {
      title: "Save, then send the message templates to Meta",
      body: <p className="mt-1">Save below. Then use “Message templates” on this page so Meta approves the reminders for your number.</p>,
    },
  ];

  return (
    <div className="rounded-2xl border border-border/80 bg-muted/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-foreground">Your clinic&apos;s own WhatsApp number</p>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px] font-bold",
            connected ? "bg-success/10 text-success" : "bg-muted text-muted-foreground",
          )}
        >
          {connected ? "Connected" : "Not connected"}
        </span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Patients chat with your clinic&apos;s own verified name, with no booking code.</p>
      <ol className="mt-3 space-y-3">
        {steps.map((step, index) => (
          <li key={step.title} className="flex gap-3 text-xs text-muted-foreground">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">{index + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-foreground">{step.title}</p>
              {step.body}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
