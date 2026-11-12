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
import { AlertTriangle, ChevronDown, MessageCircle, RefreshCw, Send } from "lucide-react";
import { useState } from "react";
import { TEMPLATE_TONE_PILL, templateStatusInfo } from "./whatsapp-template-status";

export function WhatsAppTemplatesCard({
  dedicated,
  hasWaba,
}: {
  dedicated: boolean;
  hasWaba: boolean;
}) {
  const manageable = dedicated && hasWaba;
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
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <MessageCircle className="size-4 text-success" />
            WhatsApp templates
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {manageable
              ? "Your own WhatsApp number needs these templates Registered with Meta. Until then, reminders and alerts only reach patients who messaged you in the last 24 hours."
              : dedicated
                ? "Your dedicated line has no Meta WhatsApp Business Account ID saved yet. Ask ClinicTurn support to add it so you can submit templates. Showing ClinicTurn's shared templates below."
                : "ClinicTurn shared line — templates managed by ClinicTurn; status below."}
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
          {manageable ? (
            <Button
              type="button"
              size="sm"
              disabled={working || !list?.connected || list.missingTotal === 0}
              onClick={() => submitMissing.mutate(false)}
            >
              <Send className="size-3.5" />
              Submit missing{list ? ` (${list.missingTotal})` : ""}
            </Button>
          ) : null}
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
      {templates.isLoading ? <p className="text-xs text-muted-foreground">Loading template status…</p> : null}

      {list ? (
        <ul className="max-h-96 divide-y divide-border/60 overflow-auto rounded-lg border border-border/70 bg-background">
          {list.templates.map((row) => (
            <TemplateRow
              key={row.name}
              row={row}
              open={openName === row.name}
              onToggle={() => setOpenName((current) => (current === row.name ? null : row.name))}
              manageable={manageable}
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
  const registered = list.templates.filter((row) => row.status === "APPROVED").length;
  const mustHavePending = list.templates.filter((row) => row.mustHave && row.status !== "APPROVED").length;
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-medium text-foreground">
        {registered} of {list.templates.length} registered
        {mustHavePending > 0 ? (
          <span className="text-warning"> · {mustHavePending} must-have not registered yet</span>
        ) : (
          <span className="text-success"> · all must-have registered</span>
        )}
        {list.needsAction > 0 ? (
          <span className="text-muted-foreground"> · {list.needsAction} need resubmitting</span>
        ) : null}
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
  manageable,
  disabled,
  pending,
  onSubmit,
}: {
  row: ClinicWhatsAppTemplateRow;
  open: boolean;
  onToggle: () => void;
  manageable: boolean;
  disabled: boolean;
  pending: boolean;
  onSubmit: () => void;
}) {
  const info = templateStatusInfo(row.status);
  const action =
    row.status === "NOT_SUBMITTED"
      ? "Submit"
      : row.status === "REJECTED" || row.status === "PAUSED" || (row.outdated && row.status !== "PENDING" && row.status !== "IN_APPEAL")
        ? "Resubmit"
        : null;
  return (
    <li className="text-xs">
      <div className="flex items-center gap-2 px-2.5 py-2">
        <button
          type="button"
          onClick={onToggle}
          className="grid min-w-0 flex-1 grid-cols-1 items-center gap-x-3 gap-y-0.5 text-left sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
          aria-expanded={open}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <ChevronDown className={cn("size-3 shrink-0 text-muted-foreground transition-transform", !open && "-rotate-90")} />
            <span className="truncate font-mono font-semibold">{row.name}</span>
            {row.mustHave ? (
              <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-px text-[9px] font-bold uppercase text-primary">
                Must-have
              </span>
            ) : null}
          </span>
          <span className="truncate pl-[18px] text-[10px] text-muted-foreground sm:pl-0">{row.usedIn || row.trigger}</span>
        </button>
        <span
          className={cn(
            "whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold",
            TEMPLATE_TONE_PILL[info.tone],
          )}
        >
          {info.label}
        </span>
        {manageable && action ? (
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
        <div className="mx-2.5 mb-2 space-y-1">
          {row.usedIn && row.trigger && row.usedIn !== row.trigger ? (
            <p className="text-[10px] text-muted-foreground">When: {row.trigger}</p>
          ) : null}
          <p className="whitespace-pre-wrap rounded-lg bg-success/10 px-2.5 py-2 text-[11px] leading-relaxed text-success">
            {row.sample}
          </p>
        </div>
      ) : null}
    </li>
  );
}
