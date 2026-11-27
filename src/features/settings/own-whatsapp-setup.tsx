"use client";

import { Input, labelClass } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { checkWhatsAppConnection, type WhatsAppCheck } from "@/api/settings/settings.api";
import { ApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BadgeCheck, CheckCircle2, Download, ExternalLink, FileText, Headset, Lock, MessageCircle, ShieldCheck, Smartphone, XCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { WhatsAppTemplatesCard } from "./whatsapp-templates-card";

const QUALITY_TONE: Record<string, string> = {
  GREEN: "text-success",
  YELLOW: "text-warning",
  RED: "text-destructive",
};

const metaLink = "font-semibold text-primary underline-offset-2 hover:underline";

/**
 * How patients reach the clinic on WhatsApp. Two ways:
 *  1. ClinicTurn's common number: works from day one, ClinicTurn keeps every template approved.
 *  2. The clinic's own number (Pro and Enterprise): set up step by step here, or by ClinicTurn
 *     support from the admin panel. "Check connection" asks Meta before anything is saved, and the
 *     message templates are then sent to Meta for the clinic's own account.
 */
export function OwnWhatsAppSetup({
  allowed,
  connected,
  slug,
  displayPhone,
  phoneNumberId,
  businessAccountId,
  savedBusinessAccountId,
  onDisplayPhone,
  onPhoneNumberId,
  onBusinessAccountId,
  onShowPlans,
}: {
  allowed: boolean;
  connected: boolean;
  slug: string;
  displayPhone: string;
  phoneNumberId: string;
  businessAccountId: string;
  /** What is saved on the clinic: templates can be sent only once the account ID is saved. */
  savedBusinessAccountId: string;
  onDisplayPhone: (value: string) => void;
  onPhoneNumberId: (value: string) => void;
  onBusinessAccountId: (value: string) => void;
  onShowPlans: () => void;
}) {
  const session = useQuery(sessionQuery);
  const place = session.data?.clinic?.kind === "lab" ? "lab" : "clinic";
  const [result, setResult] = useState<WhatsAppCheck | null>(null);
  const [wantsOwn, setWantsOwn] = useState(false);
  const check = useMutation({
    mutationFn: () => checkWhatsAppConnection(phoneNumberId.trim(), businessAccountId.trim()),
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
  const showOwn = connected || wantsOwn || Boolean(phoneNumberId);

  const options = (
    <div className="grid grid-cols-1 gap-2.5 @xl:grid-cols-2">
      <OptionCard
        selected={!connected}
        icon={<MessageCircle className="size-4" />}
        title="ClinicTurn number (common)"
        badge="All plans"
        points={[
          "Works from day one, nothing to set up.",
          <>
            Patients send <code className="font-mono font-semibold text-foreground">BOOK {slug}</code>, or scan your booking QR.
          </>,
          "ClinicTurn keeps every message template approved for you.",
        ]}
      />
      <OptionCard
        selected={connected}
        icon={<Smartphone className="size-4" />}
        title={`Your ${place}'s own number`}
        badge={allowed || connected ? "Pro · Enterprise" : "Pro plan"}
        locked={!allowed && !connected}
        points={[
          `Chats show your ${place}'s verified name and number.`,
          "No booking code for patients to type.",
          "Templates are made in your own Meta account (one click below).",
        ]}
        action={
          !allowed && !connected ? (
            <Button type="button" size="sm" variant="outline" className="text-xs" onClick={onShowPlans}>
              <Lock className="mr-1 size-3" /> Upgrade to Pro
            </Button>
          ) : !showOwn ? (
            <Button type="button" size="sm" className="text-xs" onClick={() => setWantsOwn(true)}>
              Connect my number
            </Button>
          ) : null
        }
      />
    </div>
  );

  if ((!allowed && !connected) || !showOwn) {
    return (
      <div className="@container space-y-3 rounded-2xl border border-border/80 bg-muted/10 p-4">
        <Heading connected={connected} />
        {options}
        <SetupGuide />
        <SupportNote />
        {/* The common number's templates, read-only: what patients receive today. */}
        <WhatsAppTemplatesCard dedicated={false} hasWaba={false} />
      </div>
    );
  }

  const steps = [
    {
      title: "Get a number ready",
      body: (
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          <li>A mobile or landline that is not on the WhatsApp or WhatsApp Business app (delete the account there first).</li>
          <li>A Meta Business account for the {place}. Business verification helps Meta approve the display name quickly.</li>
        </ul>
      ),
    },
    {
      title: "Add the number in Meta and share it with ClinicTurn",
      body: (
        <ol className="mt-1 list-decimal space-y-0.5 pl-4">
          <li>
            Open{" "}
            <a className={metaLink} href="https://business.facebook.com/wa/manage/home/" target="_blank" rel="noreferrer">
              WhatsApp Manager <ExternalLink className="inline size-3" />
            </a>{" "}
            → Phone numbers → Add phone number. Enter the {place} name as the display name and verify by SMS or call.
          </li>
          <li>
            In{" "}
            <a className={metaLink} href="https://business.facebook.com/settings/whatsapp-business-accounts" target="_blank" rel="noreferrer">
              Business Settings → WhatsApp accounts <ExternalLink className="inline size-3" />
            </a>{" "}
            → your account → Partners → Assign partner, add ClinicTurn with full control.{" "}
            <Link className={metaLink} href="/app/support">
              Ask support for our partner ID
            </Link>
            .
          </li>
          <li>On the API setup page, copy the <b className="text-foreground">Phone number ID</b> and the <b className="text-foreground">WhatsApp Business Account ID</b>.</li>
        </ol>
      ),
    },
    {
      title: "Enter the details and check the connection",
      body: (
        <div className="mt-2 flex flex-col gap-2.5">
          <div className="grid grid-cols-1 gap-2.5 @2xl:grid-cols-3">
            <label className={cn(labelClass, "text-[11px]")}>
              Number shown to patients
              <Input
                className="font-mono text-xs"
                placeholder="+91 98765 43210"
                inputMode="tel"
                value={displayPhone}
                onChange={(event) => onDisplayPhone(event.target.value)}
              />
            </label>
            <label className={cn(labelClass, "text-[11px]")}>
              Phone number ID
              <Input
                className="font-mono text-xs"
                placeholder="e.g. 109876543210123"
                inputMode="numeric"
                value={phoneNumberId}
                onChange={(event) => {
                  setResult(null);
                  onPhoneNumberId(event.target.value.replace(/\D/g, ""));
                }}
              />
            </label>
            <label className={cn(labelClass, "text-[11px]")}>
              WhatsApp Business Account ID
              <Input
                className="font-mono text-xs"
                placeholder="e.g. 294819204918204"
                inputMode="numeric"
                value={businessAccountId}
                onChange={(event) => {
                  setResult(null);
                  onBusinessAccountId(event.target.value.replace(/\D/g, ""));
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
                {result.ok ? <CheckCircle2 className="size-3.5 shrink-0" /> : <XCircle className="size-3.5 shrink-0" />}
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
      title: "Save at the bottom of this page",
      body: <p className="mt-1">Your number goes live once the number, Phone number ID, and account ID are saved.</p>,
    },
    {
      title: "Send the message templates to Meta",
      body: (
        <div className="mt-1 space-y-1">
          <p>
            Every automatic message (booking, reminder, turn alert, prescription…) is a template Meta must approve for your own account. Press{" "}
            <b className="text-foreground">Send all to Meta</b> below. Meta usually decides within minutes, at most 24 hours.
          </p>
          <p>
            Until a template is approved on your number, that message still goes from the ClinicTurn number, so no patient misses it.
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className="@container space-y-3 rounded-2xl border border-border/80 bg-muted/10 p-4">
      <Heading connected={connected} />
      {options}
      <SetupGuide />
      <ol className="space-y-3 rounded-xl border border-border/70 bg-card p-3.5">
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
      <SupportNote />
      <WhatsAppTemplatesCard dedicated={connected} hasWaba={Boolean(savedBusinessAccountId.trim())} />
    </div>
  );
}

function Heading({ connected }: { connected: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <p className="text-sm font-semibold text-foreground">How patients reach you on WhatsApp</p>
        <p className="text-xs text-muted-foreground">Pick one. You can move to your own number later; bookings and history stay.</p>
      </div>
      <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-bold", connected ? "bg-success/10 text-success" : "bg-muted text-muted-foreground")}>
        {connected ? "Own number connected" : "On the ClinicTurn number"}
      </span>
    </div>
  );
}

/** The step-by-step PDF (Meta account, number, payment, partner access, IDs, templates), to read or print. */
function SetupGuide() {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/70 bg-card px-3.5 py-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
        <FileText className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-foreground">Setup guide (PDF)</p>
        <p className="text-[11px] text-muted-foreground">Every step to connect your own WhatsApp number, in simple English. 8 pages, print-ready.</p>
      </div>
      <a
        href="/guides/whatsapp-setup-guide.pdf"
        download="ClinicTurn-WhatsApp-setup-guide.pdf"
        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
      >
        <Download className="size-3.5" />
        Download
      </a>
      <a href="/guides/whatsapp-setup-guide.pdf" target="_blank" rel="noreferrer" className="text-xs font-semibold text-primary hover:underline">
        Open
      </a>
    </div>
  );
}

function SupportNote() {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-primary/5 px-3 py-2 text-[11px] text-muted-foreground">
      <Headset className="mt-px size-3.5 shrink-0 text-primary" />
      <span>
        Prefer help? ClinicTurn support can connect your number and send the templates for you.{" "}
        <Link className={metaLink} href="/app/support">
          Ask support
        </Link>
        .
      </span>
    </p>
  );
}

function OptionCard({
  selected,
  icon,
  title,
  badge,
  points,
  locked,
  action,
}: {
  selected: boolean;
  icon: React.ReactNode;
  title: string;
  badge: string;
  points: React.ReactNode[];
  locked?: boolean;
  action?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-xl border p-3.5",
        selected ? "border-primary/50 bg-primary/[0.04] ring-1 ring-primary/20" : "border-border/80 bg-card",
        locked && "opacity-90",
      )}
    >
      <div className="flex items-center gap-2">
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
          {icon}
        </span>
        <p className="min-w-0 flex-1 text-[13px] font-semibold text-foreground">{title}</p>
        <span className="shrink-0 rounded-full bg-muted px-1.5 py-px text-[10px] font-bold text-muted-foreground">{badge}</span>
      </div>
      <ul className="mt-2 flex-1 space-y-1 text-[11px] text-muted-foreground">
        {points.map((point, index) => (
          <li key={index} className="flex gap-1.5">
            <CheckCircle2 className={cn("mt-px size-3 shrink-0", selected ? "text-primary" : "text-muted-foreground/60")} />
            <span>{point}</span>
          </li>
        ))}
      </ul>
      {selected ? <p className="mt-2 text-[11px] font-semibold text-primary">In use now</p> : null}
      {action ? <div className="mt-2.5">{action}</div> : null}
    </div>
  );
}
