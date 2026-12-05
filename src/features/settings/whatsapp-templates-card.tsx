"use client";

import { toast } from "@/components/ui/toaster";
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
import { ChevronDown, MessageCircle, RefreshCw, Send } from "lucide-react";
import { useState } from "react";
import { TEMPLATE_LABELS } from "@/features/messages/chats";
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
  const [openName, setOpenName] = useState<string | null>(null);
  // On the shared number there is nothing to do here, so the list stays folded until asked for.
  const [showList, setShowList] = useState(dedicated);

  const templates = useQuery(clinicWhatsAppTemplatesQuery);
  const list = templates.data;
  const queryKey = clinicWhatsAppTemplatesQuery.queryKey;

  const submitMissing = useMutation({
    mutationFn: (mustHaveOnly: boolean) => submitClinicMissingWhatsAppTemplates({ mustHaveOnly }),
    onSuccess: (data) => {
      const failed = data.results.filter((row) => row.error);
      toast.success(`Sent ${data.submitted} to Meta for review.`);
      if (failed.length) toast.error(failed.map((row) => `${row.name}: ${row.error}`).join(" · "));
      queryClient.setQueryData(queryKey, data.list);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Submit failed");
    },
  });

  const submitOne = useMutation({
    mutationFn: (name: string) => submitClinicWhatsAppTemplate(name),
    onSuccess: (data) => {
      toast.success(data.action === "unchanged" ? `${data.name} is already up to date.` : `${data.name} sent to Meta for review.`);
      queryClient.setQueryData(queryKey, data.list);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Submit failed");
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
              ? "Made in your own Meta account. Send the missing ones to Meta; each shows Registered once approved."
              : dedicated
                ? "Save your WhatsApp Business Account ID above to make the templates in your own account. Showing the ClinicTurn templates for now."
                : "On the ClinicTurn number these are approved for you. Nothing to do here."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!dedicated ? (
            <Button type="button" size="sm" variant="outline" aria-expanded={showList} onClick={() => setShowList((value) => !value)}>
              <ChevronDown className={cn("size-3.5 transition-transform", showList && "rotate-180")} />
              {showList ? "Hide the list" : "See what patients receive"}
            </Button>
          ) : null}
          {dedicated ? (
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
          ) : null}
          {manageable ? (
            <Button
              type="button"
              size="sm"
              disabled={working || !list?.connected || list.missingTotal === 0}
              onClick={() => submitMissing.mutate(false)}
            >
              <Send className="size-3.5" />
              Send all to Meta{list && list.missingTotal > 0 ? ` (${list.missingTotal})` : ""}
            </Button>
          ) : null}
        </div>
      </div>

      {list && dedicated ? <Summary list={list} /> : null}
      {templates.isError ? (
        <p className="text-xs text-destructive">
          {templates.error instanceof ApiError ? templates.error.message : "Could not load templates"}
        </p>
      ) : null}
      {templates.isLoading ? <p className="text-xs text-muted-foreground">Loading template status…</p> : null}

      {list && showList ? (
        <ul className="max-h-96 divide-y divide-border/60 overflow-auto rounded-lg border border-border/70 bg-background">
          {list.templates.map((row) => (
            <TemplateRow
              key={row.name}
              row={row}
              open={openName === row.name}
              onToggle={() => setOpenName((current) => (current === row.name ? null : row.name))}
              manageable={manageable}
              plain={!dedicated}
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
  // Live Meta status = what patients actually receive today.
  const registered = list.templates.filter((row) => (row.liveStatus ?? row.status) === "APPROVED").length;
  if (!list.connected) {
    return <p className="text-[11px] text-muted-foreground">Meta status is not available right now. Tap a template to see its message.</p>;
  }
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-medium text-foreground">
        {registered} of {list.templates.length} live templates registered
        {registered === list.templates.length ? (
          <span className="text-success"> · sending normally</span>
        ) : null}
      </p>
    </div>
  );
}

function TemplateRow({
  row,
  open,
  onToggle,
  manageable,
  plain,
  disabled,
  pending,
  onSubmit,
}: {
  row: ClinicWhatsAppTemplateRow;
  open: boolean;
  onToggle: () => void;
  manageable: boolean;
  /** The shared number: say what each message is for, not its Meta name or status. */
  plain: boolean;
  disabled: boolean;
  pending: boolean;
  onSubmit: () => void;
}) {
  const info = templateStatusInfo(row.liveStatus ?? row.status);
  const live = row.liveStatus ?? row.status;
  const action =
    live === "NOT_SUBMITTED"
      ? "Submit"
      : live === "REJECTED" || live === "PAUSED"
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
            {plain ? <span className="truncate font-semibold">{TEMPLATE_LABELS[row.name] ?? row.name.replace(/_/g, " ")}</span> : <span className="truncate font-mono font-semibold">{row.name}</span>}
            {row.mustHave && !plain ? (
              <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-px text-[11px] font-semibold text-primary">
                Must-have
              </span>
            ) : null}
          </span>
          <span className="truncate pl-[18px] text-[10px] text-muted-foreground sm:pl-0">{row.usedIn || row.trigger}</span>
        </button>
        {plain ? null : (
          <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold", TEMPLATE_TONE_PILL[info.tone])}>{info.label}</span>
        )}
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
