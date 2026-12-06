"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { feedbackQuery, setFeedbackFollowedUp, type FeedbackItem } from "@/api/feedback/feedback.api";
import { Page, PageHeader } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PanelHead, Segmented, StatCard } from "@/components/ui/panel-kit";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, MessageSquareText, Smile, Star, Stethoscope, ThumbsDown } from "lucide-react";
import { useState } from "react";

type Filter = "all" | "follow" | "happy";

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((index) => (
        <Star key={index} className={cn("size-3.5", index <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40")} />
      ))}
    </span>
  );
}

/**
 * What patients said after their visit: buttons on the WhatsApp feedback message, and what unhappy
 * patients wrote about what went wrong. The desk calls them back and marks it followed up.
 */
export function FeedbackScreen() {
  const session = useQuery(sessionQuery);
  const role = session.data?.role;
  const canFollowUp = role === "owner" || role === "receptionist" || session.data?.soloDesk === true;
  const [days, setDays] = useState(30);
  const [filter, setFilter] = useState<Filter>("all");
  const feedback = useQuery(feedbackQuery(days));
  const queryClient = useQueryClient();
  const follow = useMutation({
    mutationFn: (input: { id: string; done: boolean }) => setFeedbackFollowedUp(input.id, input.done),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["feedback"] }),
  });

  const items = (feedback.data?.items ?? []).filter((row) =>
    filter === "follow" ? row.rating <= 3 && !row.followedUpAt : filter === "happy" ? row.rating >= 4 : true,
  );
  const summary = feedback.data?.summary;

  return (
    <Page>
      <PageHeader
        title="Patient feedback"
        detail={role === "doctor" ? "What your patients said after their visit." : "What patients said after their visit, on WhatsApp."}
        action={
          <Segmented
            label="Period"
            value={String(days)}
            onChange={(value) => setDays(Number(value))}
            options={[7, 30, 90].map((value) => ({ value: String(value), label: `${value} days` }))}
          />
        }
      />

      {feedback.isPending ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : feedback.isError ? (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {feedback.error instanceof ApiError ? feedback.error.message : "Could not load feedback."}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard icon={Star} tone="warn" label="Average rating" value={summary?.average != null ? `${summary.average} / 5` : "—"} hint={`Last ${days} days`} />
            <StatCard icon={Smile} tone="good" label="Happy patients" value={summary?.happyPercent != null ? `${summary.happyPercent}%` : "—"} hint="Rated 4 or 5" />
            <StatCard icon={MessageSquareText} label="Ratings" value={String(summary?.count ?? 0)} hint="Replies on WhatsApp" />
            <StatCard
              icon={ThumbsDown}
              tone={summary && summary.toFollowUp > 0 ? "bad" : "default"}
              label="To call back"
              value={String(summary?.toFollowUp ?? 0)}
              hint="Unhappy, not called yet"
            />
          </div>

          {summary && summary.byDoctor.length > 1 ? (
            <section className="rounded-2xl border border-border/60 bg-card p-4 shadow-card sm:p-5">
              <PanelHead icon={Stethoscope} title="By doctor" hint="Average rating per doctor" />
              <ul className="mt-2 divide-y divide-border/70">
                {summary.byDoctor.map((row) => (
                  <li key={row.doctorId ?? "none"} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="font-medium">{row.doctorName}</span>
                    <span className="flex items-center gap-3 text-xs text-muted-foreground">
                      <Stars rating={Math.round(row.average)} />
                      <span className="tabular-nums">
                        {row.average} · {row.count} rating{row.count === 1 ? "" : "s"}
                        {row.unhappy ? ` · ${row.unhappy} unhappy` : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="rounded-2xl border border-border/60 bg-card shadow-card">
            <PanelHead
              icon={MessageSquareText}
              title="Ratings"
              hint="Newest first"
              className="border-b border-border/60 p-4 sm:px-5"
              action={
                <Segmented
                  label="Filter"
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { value: "all", label: "All" },
                    { value: "follow", label: "To call back", count: feedback.data?.summary.toFollowUp },
                    { value: "happy", label: "Happy" },
                  ]}
                />
              }
            />
            {items.length === 0 ? (
              <p className="mx-auto max-w-lg p-8 text-center text-sm text-muted-foreground">
                {feedback.data?.items.length
                  ? "Nothing here for this filter."
                  : `No ratings yet. When a visit is marked done, the patient gets a WhatsApp message with Excellent, Good and Not happy buttons. It goes out once ${role === "owner" ? "your Google review link is saved in Settings → Profile" : "the owner saves the clinic's Google review link"}.`}
              </p>
            ) : (
              <ul className="divide-y divide-border/70">
                {items.map((row) => (
                  <FeedbackRow
                    key={row.id}
                    row={row}
                    canFollowUp={canFollowUp}
                    busy={follow.isPending && follow.variables?.id === row.id}
                    onFollow={(done) => follow.mutate({ id: row.id, done })}
                  />
                ))}
              </ul>
            )}
          </section>
          {follow.error ? <p className="text-xs text-destructive">{follow.error instanceof ApiError ? follow.error.message : "Could not save."}</p> : null}
        </>
      )}
    </Page>
  );
}

function FeedbackRow({ row, canFollowUp, busy, onFollow }: { row: FeedbackItem; canFollowUp: boolean; busy: boolean; onFollow: (done: boolean) => void }) {
  const unhappy = row.rating <= 3;
  const when = new Date(row.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return (
    <li className={cn("flex flex-wrap items-start gap-3 px-4 py-3.5 sm:px-5", unhappy && !row.followedUpAt && "bg-destructive/[0.03]")}>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <Stars rating={row.rating} />
          <span className="font-semibold">{row.patientName}</span>
          <span className="font-mono text-xs text-muted-foreground">••{row.phoneLast4}</span>
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {row.doctorName ? `${row.doctorName} · ` : ""}
          {row.visitDate ? `visit ${row.visitDate.split("-").reverse().join("/")} · ` : ""}
          rated {when}
        </p>
        {row.comment ? <p className="mt-1.5 rounded-lg bg-muted/50 px-2.5 py-1.5 text-sm">“{row.comment}”</p> : null}
        {unhappy && !row.comment ? <p className="mt-1 text-xs text-muted-foreground">No note yet. They were asked what went wrong.</p> : null}
      </div>
      {unhappy ? (
        row.followedUpAt ? (
          <div className="flex items-center gap-2 text-xs text-success">
            <CheckCircle2 className="size-4" />
            Called back{row.followedUpBy ? ` by ${row.followedUpBy}` : ""}
            {canFollowUp ? (
              <button type="button" disabled={busy} onClick={() => onFollow(false)} className="text-muted-foreground underline-offset-2 hover:underline">
                Undo
              </button>
            ) : null}
          </div>
        ) : canFollowUp ? (
          <Button type="button" size="sm" variant="outline" className="h-8 text-xs" disabled={busy} onClick={() => onFollow(true)}>
            {busy ? "Saving…" : "Mark called back"}
          </Button>
        ) : null
      ) : null}
    </li>
  );
}
