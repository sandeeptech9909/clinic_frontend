"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import {
  clinicWhatsAppTemplatesQuery,
  submitClinicMissingWhatsAppTemplates,
  submitClinicWhatsAppTemplate,
  type ClinicWhatsAppTemplateRow,
} from "@/api/settings/settings.api";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Loader2, Send } from "lucide-react";
import { useEffect, useState } from "react";

/** "919876543210" → "+91 98765 43210". */
function showPhone(digits: string | null | undefined) {
  const clean = (digits ?? "").replace(/\D/g, "");
  if (clean.length === 12 && clean.startsWith("91")) return `+91 ${clean.slice(2, 7)} ${clean.slice(7)}`;
  return clean ? `+${clean}` : null;
}

const STATUS: Record<string, { label: string; tone: string }> = {
  APPROVED: { label: "Approved", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  PENDING: { label: "In review", tone: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  IN_APPEAL: { label: "In review", tone: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  REJECTED: { label: "Rejected", tone: "bg-destructive/10 text-destructive" },
  PAUSED: { label: "Paused", tone: "bg-destructive/10 text-destructive" },
  DISABLED: { label: "Disabled", tone: "bg-destructive/10 text-destructive" },
  NOT_SUBMITTED: { label: "Not submitted", tone: "bg-muted text-muted-foreground" },
  NOT_CONNECTED: { label: "Not connected", tone: "bg-muted text-muted-foreground" },
};

/** What the row's sending version needs: nothing, a first submit, or a resubmit. */
function needsSubmit(row: ClinicWhatsAppTemplateRow) {
  const live = row.liveStatus ?? row.status;
  return live === "NOT_SUBMITTED" || live === "REJECTED" || row.outdated || (row.hasNext && row.nextStatus === "NOT_SUBMITTED");
}

/**
 * Top of the Messages page: which WhatsApp number sends the clinic's messages. A clinic that set up
 * its own number stays on the ClinicTurn number until Meta approves every template; from then on
 * only its own number is used.
 */
export function WhatsAppLineBar({
  configured,
  live,
  sharedDigits,
  ownDigits,
  isOwner,
}: {
  /** The clinic entered its own number. */
  configured: boolean;
  /** Its templates are all approved and it sends from its own number. */
  live: boolean;
  sharedDigits: string | null | undefined;
  ownDigits: string | null | undefined;
  isOwner: boolean;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  // While waiting for Meta, look again every few minutes so the switch shows without a reload.
  const templates = useQuery({ ...clinicWhatsAppTemplatesQuery, enabled: configured, refetchInterval: configured && !live ? 5 * 60_000 : false });
  const wentLive = Boolean(templates.data?.ownLineLiveAt);
  useEffect(() => {
    if (wentLive && !live) void queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
  }, [wentLive, live, queryClient]);
  const rows = templates.data?.templates ?? [];
  const toSubmit = rows.filter(needsSubmit).length;
  const approved = rows.filter((row) => (row.liveStatus ?? row.status) === "APPROVED").length;
  const own = showPhone(ownDigits);
  const phone = live ? own : showPhone(sharedDigits);

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/80 bg-card px-3 py-2.5 shadow-card sm:px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#25D366]/12 text-[#25D366]">
          <WhatsAppIcon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">
            WhatsApp{phone ? <span className="font-mono tabular-nums"> · {phone}</span> : null}
            {live ? <span className="ml-1.5 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">Your number</span> : null}
          </p>
          <p className="text-xs text-muted-foreground">
            {live
              ? "All messages go from your own number. Meta bills your WhatsApp Business account."
              : configured
                ? `Your number${own ? ` ${own}` : ""} starts once Meta approves all templates${rows.length ? ` (${approved} of ${rows.length} approved)` : ""}. Until then ClinicTurn's number sends.`
                : "ClinicTurn's shared number sends your messages."}
          </p>
        </div>
      </div>
      {configured ? (
        <Button type="button" size="sm" variant={!live && toSubmit > 0 ? "default" : "outline"} onClick={() => setOpen(true)} className="gap-1.5">
          <FileText className="size-3.5" />
          Message templates
          {toSubmit > 0 ? (
            <span className="rounded-full bg-amber-500/15 px-1.5 text-[11px] font-bold text-amber-700 tabular-nums dark:text-amber-400">{toSubmit}</span>
          ) : null}
        </Button>
      ) : null}
      {configured ? <TemplatesModal open={open} onClose={() => setOpen(false)} isOwner={isOwner} live={live} /> : null}
    </div>
  );
}

function TemplatesModal({ open, onClose, isOwner, live }: { open: boolean; onClose: () => void; isOwner: boolean; live: boolean }) {
  const queryClient = useQueryClient();
  const templates = useQuery({ ...clinicWhatsAppTemplatesQuery, enabled: open });
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const save = (list: NonNullable<typeof templates.data>) => queryClient.setQueryData(clinicWhatsAppTemplatesQuery.queryKey, list);
  const fail = (error: unknown) => setNote({ ok: false, text: error instanceof ApiError ? error.message : "Could not reach WhatsApp. Try again." });

  const all = useMutation({
    mutationFn: () => submitClinicMissingWhatsAppTemplates(),
    onSuccess: (result) => {
      save(result.list);
      setNote({
        ok: result.failed === 0,
        text:
          result.failed === 0
            ? `${result.submitted} sent to Meta for approval. Approval usually takes a few minutes to a day.`
            : `${result.submitted} sent, ${result.failed} could not be sent. Check the rows marked below.`,
      });
    },
    onError: fail,
  });
  const one = useMutation({
    mutationFn: (name: string) => submitClinicWhatsAppTemplate(name),
    onSuccess: (result) => {
      save(result.list);
      setNote({ ok: true, text: `“${result.name}” sent to Meta for approval.` });
    },
    onError: fail,
  });

  const rows = templates.data?.templates ?? [];
  const pending = rows.filter(needsSubmit);
  const busy = all.isPending || one.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="WhatsApp message templates"
      description={
        live
          ? "Your own number is live: every message goes from it. Keep all templates approved, a rejected one cannot be sent."
          : "Send every template to Meta once. When all are approved, your messages switch to your own number and ClinicTurn's number stops."
      }
      footer={
        isOwner ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {!templates.data
                ? ""
                : !templates.data.connected
                  ? "Your WhatsApp account is not reachable yet, so templates cannot be sent."
                  : pending.length > 0
                    ? `${pending.length} of ${rows.length} still need to be sent.`
                    : "All templates are sent."}
            </p>
            <Button type="button" disabled={busy || pending.length === 0 || !templates.data?.connected} onClick={() => all.mutate()} className="gap-1.5">
              {all.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {all.isPending ? "Sending…" : pending.length > 0 ? `Send all ${pending.length} for approval` : "Send all for approval"}
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Only the clinic owner can send templates for approval.</p>
        )
      }
    >
      {templates.isPending ? (
        <div className="flex flex-col gap-2">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : templates.isError ? (
        <p className="text-sm text-destructive">{templates.error instanceof ApiError ? templates.error.message : "Could not load templates."}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {templates.data.connectionError ? (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              {templates.data.connectionError}
            </p>
          ) : null}
          {note ? (
            <p className={cn("rounded-xl px-3 py-2 text-xs", note.ok ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300" : "bg-destructive/10 text-destructive")}>
              {note.text}
            </p>
          ) : null}
          <ul className="divide-y divide-border/70 rounded-xl border border-border/80">
            {rows.map((row) => {
              const live = row.liveStatus ?? row.status;
              const badge = STATUS[live] ?? { label: live, tone: "bg-muted text-muted-foreground" };
              const submitting = one.isPending && one.variables === row.name;
              return (
                <li key={row.name} className="flex items-start gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                      {row.usedIn || row.trigger || row.name}
                      {row.mustHave ? <span className="rounded bg-primary/10 px-1 text-[10px] font-semibold text-primary">Needed</span> : null}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{row.sample || row.body}</p>
                    {live === "REJECTED" && row.rejectedReason ? <p className="mt-0.5 text-[11px] text-destructive">Meta: {row.rejectedReason}</p> : null}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", badge.tone)}>{row.outdated && live === "APPROVED" ? "Update ready" : badge.label}</span>
                    {isOwner && needsSubmit(row) && templates.data.connected ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => one.mutate(row.name)}
                        className="text-[11px] font-semibold text-primary hover:underline disabled:opacity-50"
                      >
                        {submitting ? "Sending…" : live === "REJECTED" || row.outdated ? "Send again" : "Send"}
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Modal>
  );
}
