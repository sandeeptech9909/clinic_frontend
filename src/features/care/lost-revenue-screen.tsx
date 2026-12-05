"use client";

import {
  LOST_PERIODS,
  lostRevenueQuery,
  recallLost,
  type LostItem,
  type LostKind,
} from "@/api/care/insights.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { FilterBar, FilterChip, PeriodPicker } from "@/components/ui/filters";
import { Card } from "@/features/dashboard/clinic-overview";
import { cn } from "@/lib/utils";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  CalendarX2,
  Check,
  ClipboardList,
  IdCard,
  ListFilter,
  MessageCircle,
  Phone,
  RotateCcw,
  Send,
  Stethoscope,
  UserX,
} from "lucide-react";
import { useMemo, useState } from "react";

const rupees = (value: number) =>
  `₹${Math.round(value).toLocaleString("en-IN")}`;
const shortDate = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

const KIND: Record<
  LostKind,
  {
    label: string;
    short: string;
    icon: typeof UserX;
    bar: string;
    chip: string;
  }
> = {
  followup: {
    label: "Follow-ups not done",
    short: "Follow-up",
    icon: RotateCcw,
    bar: "bg-primary",
    chip: "bg-primary/10 text-primary",
  },
  noshow: {
    label: "Missed visits",
    short: "Missed visit",
    icon: CalendarX2,
    bar: "bg-warning",
    chip: "bg-warning/12 text-warning",
  },
  membership: {
    label: "Memberships not renewed",
    short: "Membership",
    icon: IdCard,
    bar: "bg-chart-3",
    chip: "bg-chart-3/15 text-chart-3",
  },
  plan: {
    label: "Treatment plans stopped",
    short: "Plan stopped",
    icon: ClipboardList,
    bar: "bg-chart-5",
    chip: "bg-chart-5/15 text-chart-5",
  },
};

const keyOf = (item: Pick<LostItem, "kind" | "id">) =>
  `${item.kind}:${item.id}`;

/**
 * Money that slipped away: patients the doctor asked back who never came, missed visits never
 * rebooked, memberships that ran out, and treatment plans that stopped. Each with what it was
 * worth, and one tap to ask them back on WhatsApp (once a week at most).
 */
export function LostRevenueScreen() {
  const queryClient = useQueryClient();
  const [days, setDays] = useState<(typeof LOST_PERIODS)[number]>(30);
  const [kind, setKind] = useState<"all" | LostKind>("all");
  const [query, setQuery] = useState("");
  const [doctor, setDoctor] = useState("");
  const [state, setState] = useState<"" | "can" | "asked" | "blocked">("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<LostItem[] | null>(null);
  const report = useQuery({
    ...lostRevenueQuery(days),
    placeholderData: keepPreviousData,
  });
  const data = report.data;

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.items ?? []).filter(
      (item) =>
        (kind === "all" || item.kind === kind) &&
        (!doctor || item.doctorName === doctor) &&
        (!q ||
          `${item.patientName} ${item.phone.slice(-4)}`
            .toLowerCase()
            .includes(q)),
    );
  }, [data, kind, doctor, query]);
  // Who can be asked now: WhatsApp allowed and not asked in the last week.
  const askable = (item: LostItem) =>
    !item.blocked &&
    !(
      item.recalledAt &&
      Date.now() - Date.parse(item.recalledAt) < 7 * 86_400_000
    );
  const rows = matching.filter((item) =>
    state === "can"
      ? askable(item)
      : state === "asked"
        ? Boolean(item.recalledAt)
        : state === "blocked"
          ? Boolean(item.blocked)
          : true,
  );
  const doctorNames = [
    ...new Set(
      (data?.items ?? [])
        .map((item) => item.doctorName)
        .filter((name): name is string => Boolean(name)),
    ),
  ].sort();
  const askableRows = rows.filter(askable);
  const pickedRows = rows.filter((item) => picked.has(keyOf(item)));

  const send = useMutation({
    mutationFn: (items: LostItem[]) =>
      recallLost(
        days,
        items.map(({ kind, id }) => ({ kind, id })),
      ),
    onSuccess: async (result) => {
      setConfirm(null);
      setPicked(new Set());
      if (result.sent)
        toast.success(
          `${result.sent} ${result.sent === 1 ? "patient is" : "patients are"} asked back on WhatsApp.${result.skipped ? ` ${result.skipped} skipped.` : ""}`,
        );
      else
        toast.error(
          "Nothing was sent. Those patients were asked recently or cannot get WhatsApp.",
        );
      await queryClient.invalidateQueries({ queryKey: ["lost-revenue"] });
    },
    onError: (error) => toast.error(error),
  });

  function toggle(item: LostItem) {
    setPicked((current) => {
      const next = new Set(current);
      const key = keyOf(item);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const allPicked =
    askableRows.length > 0 &&
    askableRows.every((item) => picked.has(keyOf(item)));
  const shownKinds = data?.shownKinds ?? ["followup", "noshow"];

  return (
    <Page>
      <FilterBar
        search={{
          value: query,
          onChange: setQuery,
          placeholder: "Search patient or last 4 digits",
        }}
        active={
          [query, doctor, state, kind === "all" ? "" : kind].filter(Boolean)
            .length
        }
        onClear={() => {
          setQuery("");
          setDoctor("");
          setState("");
          setKind("all");
        }}
      >
        {data ? (
          <PeriodPicker
            value={String(days)}
            onChange={(value) => {
              setDays(Number(value) as (typeof LOST_PERIODS)[number]);
              setPicked(new Set());
            }}
            from={data.from}
            to={data.to}
            presets={LOST_PERIODS.map((value) => ({
              value: String(value),
              label: `Last ${value} days`,
            }))}
          />
        ) : null}
        <FilterChip
          label="Reason"
          icon={ListFilter}
          value={kind === "all" ? "" : kind}
          onChange={(value) => setKind(value || "all")}
          allLabel="Any reason"
          options={(data?.shownKinds ?? ["followup", "noshow"]).map((k) => ({
            value: k,
            label: KIND[k].label,
          }))}
        />
        {doctorNames.length > 1 ? (
          <FilterChip
            label="Doctor"
            icon={Stethoscope}
            value={doctor}
            onChange={setDoctor}
            allLabel="All doctors"
            options={doctorNames.map((name) => ({ value: name, label: name }))}
          />
        ) : null}
        <FilterChip
          label="WhatsApp"
          icon={MessageCircle}
          value={state}
          onChange={setState}
          allLabel="Everyone"
          options={[
            { value: "can", label: "Can be asked now" },
            { value: "asked", label: "Already asked" },
            { value: "blocked", label: "Cannot get WhatsApp" },
          ]}
        />
      </FilterBar>

      {/* The total, then where it went: one card, each part filters the list. */}
      <Card className="grid shrink-0 grid-cols-2 gap-px overflow-hidden bg-border/60 p-0 sm:p-0 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none [&>*]:bg-card">
        <div className="col-span-2 flex flex-col justify-between gap-3 px-4 py-4 sm:px-5 lg:col-span-1 lg:min-w-[17rem]">
          {report.isPending ? (
            <Skeleton className="h-20 rounded-xl" />
          ) : (
            <>
              <div>
                <p className="text-[12px] text-muted-foreground">
                  Slipped away in the last {days} days
                </p>
                <p className="mt-1 text-[30px] leading-none font-semibold tracking-[-0.03em] tabular-nums text-foreground">
                  {rupees(data?.total ?? 0)}
                </p>
                <p className="mt-1.5 text-[12px] text-muted-foreground">
                  {data?.patients
                    ? `${data.patients} ${data.patients === 1 ? "patient" : "patients"} did not come back${data.recalledThisPeriod ? ` · ${data.recalledThisPeriod} already asked` : ""}`
                    : "Every patient came back as planned."}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                className="h-9 w-fit gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold"
                disabled={askableRows.length === 0 || send.isPending}
                onClick={() => setConfirm(askableRows)}
              >
                <Send className="size-3.5" />
                Ask {kind === "all" ? "everyone" : "all"} back
                {askableRows.length ? ` (${askableRows.length})` : ""}
              </Button>
            </>
          )}
        </div>
        {shownKinds.map((k) => {
          const meta = KIND[k];
          const row = data?.kinds[k] ?? { count: 0, value: 0 };
          const share = data?.total
            ? Math.round((row.value / data.total) * 100)
            : 0;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(kind === k ? "all" : k)}
              className={cn(
                "flex min-w-0 flex-col gap-2 px-4 py-4 text-left transition-colors hover:bg-muted/40 sm:px-5",
                kind === k &&
                  "bg-primary/[0.04] ring-1 ring-primary/30 ring-inset",
              )}
            >
              <span className="flex items-center gap-2">
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-md",
                    meta.chip,
                  )}
                >
                  <meta.icon className="size-3.5" />
                </span>
                <span className="truncate text-[12px] text-muted-foreground">
                  {meta.label}
                </span>
              </span>
              <span className="text-[20px] leading-tight font-semibold tabular-nums">
                {rupees(row.value)}
              </span>
              <span className="mt-auto space-y-1.5">
                <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className={cn("block h-full rounded-full", meta.bar)}
                    style={{ width: `${row.value ? Math.max(4, share) : 0}%` }}
                  />
                </span>
                <span className="block text-[11.5px] text-muted-foreground">
                  {row.count} {row.count === 1 ? "patient" : "patients"} ·{" "}
                  {share}%
                </span>
              </span>
            </button>
          );
        })}
      </Card>

      <Card className="p-0 sm:p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-3">
          <p className="text-[12.5px] font-medium text-muted-foreground">
            {rows.length} {rows.length === 1 ? "patient" : "patients"}
            {rows.length
              ? ` · ${rupees(rows.reduce((total, item) => total + item.value, 0))}`
              : ""}
          </p>
          {askableRows.length ? (
            <label className="ml-auto flex items-center gap-2 text-[12.5px] font-medium text-muted-foreground">
              <input
                type="checkbox"
                className="size-4 accent-[var(--primary)]"
                checked={allPicked}
                onChange={() =>
                  setPicked(
                    allPicked ? new Set() : new Set(askableRows.map(keyOf)),
                  )
                }
              />
              Select all who can be asked
            </label>
          ) : null}
        </div>

        {report.isPending ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3].map((row) => (
              <Skeleton key={row} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : report.isError ? (
          <p className="px-4 py-10 text-center text-sm text-destructive">
            Could not load the report. Try again in a moment.
          </p>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-14 text-center">
            <span className="grid size-14 place-items-center rounded-3xl bg-success/10 text-success">
              <Check className="size-6" />
            </span>
            <p className="mt-3 text-sm font-semibold">Nothing lost here</p>
            <p className="mt-1 max-w-xs text-[12.5px] text-muted-foreground">
              Patients in this group all came back, or there were none in these{" "}
              {days} days.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border/60">
            {rows.map((item) => {
              const meta = KIND[item.kind];
              const can = askable(item);
              const key = keyOf(item);
              return (
                <li
                  key={key}
                  className={cn(
                    "flex items-start gap-3 px-4 py-3 sm:items-center",
                    picked.has(key) && "bg-primary/[0.04]",
                  )}
                >
                  <input
                    type="checkbox"
                    aria-label={`Select ${item.patientName}`}
                    className="mt-0.5 size-4 shrink-0 accent-[var(--primary)] disabled:opacity-30 sm:mt-0"
                    disabled={!can}
                    checked={picked.has(key)}
                    onChange={() => toggle(item)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-[14px] font-semibold">
                      <span className="truncate">{item.patientName}</span>
                      <span
                        className={cn(
                          "shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold",
                          meta.chip,
                        )}
                      >
                        {meta.short}
                      </span>
                    </p>
                    <p className="line-clamp-2 text-[12px] text-muted-foreground sm:truncate">
                      {item.detail}
                      {item.doctorName ? ` · ${item.doctorName}` : ""}
                    </p>
                    {item.recalledAt ? (
                      <p className="mt-0.5 text-[11.5px] font-medium text-success">
                        Asked on WhatsApp {shortDate(item.recalledAt)}
                      </p>
                    ) : item.blocked ? (
                      <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                        {item.blocked}
                      </p>
                    ) : null}
                    <div className="mt-2 flex gap-1.5 sm:hidden">
                      {item.phone ? (
                        <a
                          href={`tel:${item.phone}`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium ring-1 ring-border"
                        >
                          <Phone className="size-3.5" />
                          Call
                        </a>
                      ) : null}
                      {can ? (
                        <button
                          type="button"
                          onClick={() => setConfirm([item])}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary/8 px-2.5 text-[12.5px] font-semibold text-primary ring-1 ring-primary/25"
                        >
                          <Send className="size-3.5" />
                          Ask back
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <p
                    className={cn("shrink-0 self-start text-right text-[13.5px] font-semibold tabular-nums sm:self-center", !item.value && "font-normal text-muted-foreground")}
                    title={item.value ? undefined : "No fee set for this visit"}
                  >
                    {item.value ? rupees(item.value) : "—"}
                  </p>
                  <div className="hidden shrink-0 items-center gap-1 sm:flex">
                    {item.phone ? (
                      <a
                        href={`tel:${item.phone}`}
                        aria-label={`Call ${item.patientName}`}
                        title="Call"
                        className="grid size-9 place-items-center rounded-lg text-muted-foreground ring-1 ring-border hover:bg-muted hover:text-foreground"
                      >
                        <Phone className="size-4" />
                      </a>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-9 gap-1.5 rounded-lg px-2.5 text-[12.5px]"
                      disabled={!can || send.isPending}
                      onClick={() => setConfirm([item])}
                    >
                      <Send className="size-3.5" />
                      Ask back
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {pickedRows.length ? (
        <div className="sticky bottom-2 z-20 mx-auto flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl bg-foreground px-4 py-3 text-background shadow-pop">
          <p className="text-[13.5px] font-medium">
            {pickedRows.length} selected ·{" "}
            {rupees(pickedRows.reduce((total, item) => total + item.value, 0))}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="text-[13px] font-medium opacity-70 hover:opacity-100"
              onClick={() => setPicked(new Set())}
            >
              Clear
            </button>
            <Button
              type="button"
              className="h-9 gap-1.5 rounded-xl"
              onClick={() => setConfirm(pickedRows)}
            >
              <Send className="size-3.5" />
              Ask back
            </Button>
          </div>
        </div>
      ) : null}

      <Modal
        open={Boolean(confirm)}
        title={`Ask ${confirm?.length ?? 0} ${confirm?.length === 1 ? "patient" : "patients"} back?`}
        description="Each gets one WhatsApp message with your booking link. Patients who were asked in the last week are skipped."
        onClose={() => setConfirm(null)}
      >
        {confirm ? (
          <div className="space-y-3">
            <ul className="space-y-1 text-[13px]">
              {(Object.keys(KIND) as LostKind[]).map((k) => {
                const count = confirm.filter((item) => item.kind === k).length;
                return count ? (
                  <li key={k} className="flex justify-between">
                    <span className="text-muted-foreground">
                      {KIND[k].label}
                    </span>
                    <span className="font-semibold tabular-nums">{count}</span>
                  </li>
                ) : null;
              })}
            </ul>
            <p className="rounded-xl bg-muted/60 px-3 py-2 text-[12px] text-muted-foreground">
              Uses about {confirm.length} message{" "}
              {confirm.length === 1 ? "credit" : "credits"}. Missed-visit
              messages count as Meta marketing messages, which cost more.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setConfirm(null)}
                disabled={send.isPending}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="gap-1.5"
                loading={send.isPending}
                onClick={() => send.mutate(confirm)}
              >
                <Send className="size-4" />
                Send on WhatsApp
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </Page>
  );
}
