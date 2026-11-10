"use client";

import {
  clinicWhatsAppTemplatesQuery,
  submitClinicMissingWhatsAppTemplates,
  submitClinicWhatsAppTemplate,
  type ClinicWhatsAppTemplateRow,
  type ClinicWhatsAppTemplatesList,
} from "@/api/settings/settings.api";
import { ApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, MessageCircle, RefreshCw, Send } from "lucide-react";
import { useState } from "react";

export function WhatsAppTemplatesCard({
  dedicated,
  hasWaba,
}: {
  dedicated: boolean;
  hasWaba: boolean;
}) {
  if (!dedicated) {
    return (
      <div className="rounded-xl border border-border/70 bg-card p-3.5">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <MessageCircle className="size-4 text-success" />
          WhatsApp templates
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          This clinic uses ClinicTurn&apos;s shared WhatsApp line. ClinicTurn keeps its message templates approved
          with Meta, so there is nothing to manage here.
        </p>
      </div>
    );
  }

  if (!hasWaba) {
    return (
      <div className="rounded-xl border border-warning/30 bg-warning/5 p-3.5">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <MessageCircle className="size-4 text-warning" />
          WhatsApp templates
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Ask ClinicTurn support to save your Meta WhatsApp Business Account ID on this clinic. Then you can send the
          message templates to Meta for approval from here.
        </p>
      </div>
    );
  }

  return <DedicatedTemplatesPanel />;
}

function DedicatedTemplatesPanel() {
  const queryClient = useQueryClient();
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openName, setOpenName] = useState<string | null>(null);

  const templates = useQuery(clinicWhatsAppTemplatesQuery);
  const list = templates.data;
  const queryKey = clinicWhatsAppTemplatesQuery.queryKey;

  const submitMissing = useMutation({
    mutationFn: (mustHaveOnly: boolean) => submitClinicMissingWhatsAppTemplates({ mustHaveOnly }),
    onSuccess: (data) => {
      const failed = data.results.filter((row) => row.error);
      setBanner(`Sent ${data.submitted} to Meta for review.`);
      setError(failed.length ? failed.map((row) => `${row.name}: ${row.error}`).join(" · ") : null);
      queryClient.setQueryData(queryKey, data.list);
    },
    onError: (err) => {
      setBanner(null);
      setError(err instanceof ApiError ? err.message : "Submit failed");
    },
  });

  const submitOne = useMutation({
    mutationFn: (name: string) => submitClinicWhatsAppTemplate(name),
    onSuccess: (data) => {
      setError(null);
      setBanner(data.action === "unchanged" ? `${data.name} is already up to date.` : `${data.name} sent to Meta for review.`);
      queryClient.setQueryData(queryKey, data.list);
    },
    onError: (err) => {
      setBanner(null);
      setError(err instanceof ApiError ? err.message : "Submit failed");
    },
  });

  const working = submitMissing.isPending || submitOne.isPending;

  return (
    <div className="space-y-3 rounded-xl border border-success/20 bg-success/5 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <MessageCircle className="size-4 text-success" />
            WhatsApp templates
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Your own WhatsApp number needs these templates approved by Meta. Until then, reminders and alerts only
            reach patients who messaged you in the last 24 hours.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={templates.isFetching}
            onClick={() => void queryClient.invalidateQueries({ queryKey })}
          >
            <RefreshCw className={cn("size-3.5", templates.isFetching && "animate-spin")} />
            Refresh
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={working || !list?.connected || list.missingTotal === 0}
            onClick={() => submitMissing.mutate(false)}
          >
            <Send className="size-3.5" />
            Submit missing{list ? ` (${list.missingTotal})` : ""}
          </Button>
        </div>
      </div>

      {list ? <Summary list={list} /> : null}
      {banner ? <p className="text-xs text-success">{banner}</p> : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      {templates.isError ? (
        <p className="text-xs text-destructive">
          {templates.error instanceof ApiError ? templates.error.message : "Could not load templates"}
        </p>
      ) : null}

      {list ? (
        <ul className="max-h-80 divide-y divide-border/60 overflow-auto rounded-lg border border-border/70 bg-background">
          {list.templates.map((row) => (
            <TemplateRow
              key={row.name}
              row={row}
              open={openName === row.name}
              onToggle={() => setOpenName((current) => (current === row.name ? null : row.name))}
              disabled={working || !list.connected}
              pending={submitOne.isPending && submitOne.variables === row.name}
              onSubmit={() => submitOne.mutate(row.name)}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Summary({ list }: { list: ClinicWhatsAppTemplatesList }) {
  const approved = list.templates.filter((row) => row.status === "APPROVED").length;
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] text-muted-foreground">
        {approved} of {list.templates.length} approved
        {list.missingMustHave > 0 ? ` · ${list.missingMustHave} must-have not submitted` : ""}
        {list.needsAction > 0 ? ` · ${list.needsAction} need resubmitting` : ""}
      </p>
      {!list.connected && list.connectionError ? (
        <p className="flex items-start gap-1.5 text-[11px] text-warning">
          <AlertTriangle className="mt-0.5 size-3 shrink-0" />
          {list.connectionError}
        </p>
      ) : null}
    </div>
  );
}

function TemplateRow({
  row,
  open,
  onToggle,
  disabled,
  pending,
  onSubmit,
}: {
  row: ClinicWhatsAppTemplateRow;
  open: boolean;
  onToggle: () => void;
  disabled: boolean;
  pending: boolean;
  onSubmit: () => void;
}) {
  const action =
    row.status === "NOT_SUBMITTED"
      ? "Submit"
      : row.status === "REJECTED" || row.status === "PAUSED" || (row.outdated && row.status !== "PENDING")
        ? "Resubmit"
        : null;
  return (
    <li className="text-xs">
      <div className="flex items-center gap-2 px-2.5 py-2">
        <button type="button" onClick={onToggle} className="min-w-0 flex-1 text-left" aria-expanded={open}>
          <span className="block truncate font-mono font-semibold">{row.name}</span>
          <span className="block truncate text-[10px] text-muted-foreground">{row.trigger}</span>
        </button>
        <StatusPill status={row.status} />
        {action ? (
          <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={onSubmit}>
            {pending ? "Sending…" : action}
          </Button>
        ) : null}
      </div>
      {row.rejectedReason ? (
        <p className="px-2.5 pb-1.5 text-[10px] text-destructive">
          Meta: {row.rejectedReason.replaceAll("_", " ").toLowerCase()}
        </p>
      ) : null}
      {open ? (
        <p className="mx-2.5 mb-2 whitespace-pre-wrap rounded-lg bg-success/10 px-2.5 py-2 text-[11px] leading-relaxed text-success">
          {row.sample}
        </p>
      ) : null}
    </li>
  );
}

function StatusPill({ status }: { status: string }) {
  const tone =
    status === "APPROVED"
      ? "text-success"
      : status === "PENDING" || status === "IN_APPEAL"
        ? "text-warning"
        : status === "REJECTED" || status === "PAUSED" || status === "DISABLED"
          ? "text-destructive"
          : "text-muted-foreground";
  return (
    <span className={cn("whitespace-nowrap text-[10px] font-bold uppercase", tone)}>
      {status.replaceAll("_", " ").toLowerCase()}
    </span>
  );
}
