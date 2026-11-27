"use client";

import { ApiError } from "@/api/client";
import {
  careApi,
  careKey,
  opsApi,
  packagesQuery,
  patientCareQuery,
  patientMembershipsQuery,
  type HomeReading,
  type PatientCare,
  type TreatmentPlan,
} from "@/api/care/care.api";
import { Button } from "@/components/ui/button";
import { Input, labelClass } from "@/components/ui/field";
import { LineChart } from "@/components/ui/line-chart";
import { EmptyNote, PanelHead, Segmented } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { useCareTools, type CareToolKey } from "@/lib/care-tools";
import { InsurancePanel } from "./patient-extras";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, Boxes, CalendarCheck2, Check, HeartPulse, Plus, Trash2, Undo2 } from "lucide-react";
import { useState, type ReactNode } from "react";

type Tab = Extract<CareToolKey, "child" | "pregnancy" | "readings" | "plans" | "insurance" | "packages">;

const TABS: Array<{ key: Tab; label: string }> = [
  { key: "child", label: "Vaccines & growth" },
  { key: "pregnancy", label: "Pregnancy" },
  { key: "readings", label: "Home readings" },
  { key: "plans", label: "Treatment plans" },
  { key: "insurance", label: "Insurance" },
  { key: "packages", label: "Membership" },
];

const dateLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const rupees = (value: number) => `₹${value.toLocaleString("en-IN")}`;
const errorText = (error: unknown) => (error instanceof ApiError ? error.message : "Could not save. Try again.");

function ageFrom(dob: string, today: string) {
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dob}T00:00:00Z`)) / 86_400_000);
  if (days < 60) return `${Math.max(0, Math.floor(days / 7))} weeks`;
  const months = Math.floor(days / 30.44);
  if (months < 24) return `${months} months`;
  const years = Math.floor(months / 12);
  return `${years} yr${months % 12 ? ` ${months % 12} mo` : ""}`;
}

/** Saves through the API and puts the fresh care view straight into the cache. */
function useCareSave(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (run: () => Promise<PatientCare>) => run(),
    onSuccess: (data) => queryClient.setQueryData(careKey(patientId), data),
    onError: (error) => toast.error(errorText(error)),
  });
}

/**
 * Specialty care on the patient's file: only the tools this clinic uses (vaccines for a
 * children's clinic, plans for a dentist, readings for a diabetes clinic, and so on).
 */
export function PatientCareSection({ patientId }: { patientId: string }) {
  const tools = useCareTools();
  const tabs = TABS.filter((tab) => tools.has(tab.key));
  const [picked, setPicked] = useState<Tab | null>(null);
  const care = useQuery({ ...patientCareQuery(patientId), enabled: tabs.length > 0 });
  const save = useCareSave(patientId);
  if (!tools.ready || tabs.length === 0) return null;
  const tab = picked && tabs.some((row) => row.key === picked) ? picked : tabs[0]!.key;
  const reminderTools = tools.has("child") || tools.has("pregnancy");

  return (
    <section className="rounded-2xl border border-border/60 bg-card p-4 shadow-card sm:p-5">
      <PanelHead
        icon={HeartPulse}
        title="Specialty care"
        hint="Tools for your clinic's specialty"
        action={
          care.data && reminderTools ? (
            <button
              type="button"
              onClick={() => save.mutate(() => careApi.setReminders(patientId, !care.data!.remindersOn))}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold",
                care.data.remindersOn ? "border-primary/30 bg-primary/5 text-primary" : "border-border text-muted-foreground",
              )}
              title="WhatsApp reminders for vaccines and scans"
            >
              {care.data.remindersOn ? <Bell className="size-3.5" /> : <BellOff className="size-3.5" />}
              Reminders {care.data.remindersOn ? "on" : "off"}
            </button>
          ) : null
        }
      />
      {tabs.length > 1 ? (
        <Segmented className="mt-4" label="Care" value={tab} onChange={setPicked} options={tabs.map((row) => ({ value: row.key, label: row.label }))} />
      ) : null}
      <div className="mt-4">
        {care.isPending ? (
          <Skeleton className="h-40 w-full rounded-2xl" />
        ) : care.isError || !care.data ? (
          <p className="text-sm text-destructive">{errorText(care.error)}</p>
        ) : tab === "child" ? (
          <ChildPanel patientId={patientId} care={care.data} />
        ) : tab === "pregnancy" ? (
          <PregnancyPanel patientId={patientId} care={care.data} />
        ) : tab === "readings" ? (
          <ReadingsPanel patientId={patientId} care={care.data} />
        ) : tab === "plans" ? (
          <PlansPanel patientId={patientId} care={care.data} />
        ) : tab === "insurance" ? (
          <InsurancePanel key={care.data.insurance?.policyNo ?? "new"} patientId={patientId} care={care.data} />
        ) : (
          <MembershipPanel patientId={patientId} />
        )}
      </div>
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "warn" | "good" }) {
  return (
    <div className={cn("rounded-xl border p-3", tone === "warn" ? "border-warning/30 bg-warning/5" : tone === "good" ? "border-success/25 bg-success/5" : "border-border/70")}>
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <div className="mt-0.5 text-sm font-bold text-foreground">{value}</div>
    </div>
  );
}

function StartForm({ label, hint, button, max, onSubmit, busy }: { label: string; hint: string; button: string; max: string; onSubmit: (date: string) => void; busy: boolean }) {
  const [date, setDate] = useState("");
  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-dashed border-border p-4 sm:flex-row sm:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        if (date) onSubmit(date);
      }}
    >
      <label className={cn(labelClass, "flex-1")}>
        {label}
        <Input type="date" max={max} value={date} onChange={(event) => setDate(event.target.value)} required />
        <span className="text-[11px] font-normal text-muted-foreground">{hint}</span>
      </label>
      <Button type="submit" className="h-10 rounded-xl" disabled={!date || busy}>
        {button}
      </Button>
    </form>
  );
}

// --- Children: vaccines and growth -------------------------------------------------------------

const VACCINE_STYLE = {
  given: "bg-success/10 text-success",
  overdue: "bg-destructive/10 text-destructive",
  due: "bg-warning/15 text-warning",
  upcoming: "bg-muted text-muted-foreground",
} as const;

function ChildPanel({ patientId, care }: { patientId: string; care: PatientCare }) {
  const save = useCareSave(patientId);
  const [showAll, setShowAll] = useState(false);
  const child = care.child;
  if (!child) {
    return (
      <StartForm
        label="Child's date of birth"
        hint="The vaccine schedule (IAP) and reminders are worked out from this."
        button="Start vaccine chart"
        max={care.today}
        busy={save.isPending}
        onSubmit={(dob) => save.mutate(() => careApi.setChild(patientId, dob))}
      />
    );
  }
  const overdue = child.vaccines.filter((row) => row.status === "overdue");
  const due = child.vaccines.filter((row) => row.status === "due");
  const next = child.vaccines.find((row) => row.status === "due" || row.status === "upcoming");
  const groups = new Map<string, typeof child.vaccines>();
  for (const row of child.vaccines) {
    if (!showAll && row.status === "given") continue;
    if (!showAll && row.status === "upcoming" && next && row.dueOn > next.dueOn && row.ageLabel !== next.ageLabel) continue;
    groups.set(row.ageLabel, [...(groups.get(row.ageLabel) ?? []), row]);
  }
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Age" value={ageFrom(child.dob, care.today)} />
        <Stat label="Given" value={`${child.vaccines.filter((row) => row.status === "given").length} of ${child.vaccines.length}`} tone="good" />
        <Stat label="Overdue" value={overdue.length} tone={overdue.length ? "warn" : undefined} />
        <Stat label="Next due" value={next ? `${shortDate(next.dueOn)} · ${next.ageLabel}` : "All done"} />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">Vaccines {due.length ? <span className="text-xs font-medium text-warning">· {due.length} due soon</span> : null}</p>
          <button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={() => setShowAll((value) => !value)}>
            {showAll ? "Show what's next" : "Show full schedule"}
          </button>
        </div>
        <div className="space-y-3">
          {[...groups.entries()].map(([age, rows]) => (
            <div key={age} className="rounded-xl border border-border/70">
              <p className="border-b border-border/60 bg-muted/40 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {age} · {shortDate(rows[0]!.dueOn)}
              </p>
              <ul className="divide-y divide-border/60">
                {rows.map((row) => (
                  <li key={row.code} className="flex items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-sm">{row.name}</span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize", VACCINE_STYLE[row.status])}>
                      {row.status === "given" && row.givenOn ? `Given ${shortDate(row.givenOn)}` : row.status}
                    </span>
                    {row.status === "given" ? (
                      <button type="button" aria-label={`Undo ${row.name}`} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted" onClick={() => save.mutate(() => careApi.setVaccine(patientId, row.code, null))}>
                        <Undo2 className="size-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-primary/30 bg-primary/5 px-2.5 text-xs font-semibold text-primary hover:bg-primary/10"
                        onClick={() => save.mutate(() => careApi.setVaccine(patientId, row.code, care.today))}
                        disabled={save.isPending}
                      >
                        <Check className="size-3.5" />
                        Given today
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {groups.size === 0 ? <p className="rounded-xl bg-muted/50 p-4 text-center text-xs text-muted-foreground">Every dose on the schedule is recorded.</p> : null}
        </div>
      </div>

      <GrowthBlock patientId={patientId} care={care} />
    </div>
  );
}

function GrowthBlock({ patientId, care }: { patientId: string; care: PatientCare }) {
  const save = useCareSave(patientId);
  const [form, setForm] = useState({ date: care.today, weight: "", height: "", head: "" });
  const growth = care.child?.growth ?? [];
  const value = (raw: string) => (raw.trim() === "" ? null : Number(raw));
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">Growth</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border/70 p-3">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Weight (kg)</p>
          <LineChart unit=" kg" series={[{ name: "Weight", color: "var(--color-chart-1)", points: growth.map((row) => ({ x: row.date, y: row.weightKg })) }]} height={150} />
        </div>
        <div className="rounded-xl border border-border/70 p-3">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Height and head (cm)</p>
          <LineChart
            unit=" cm"
            height={150}
            series={[
              { name: "Height", color: "var(--color-chart-3)", points: growth.map((row) => ({ x: row.date, y: row.heightCm })) },
              { name: "Head", color: "var(--color-chart-4)", dashed: true, points: growth.map((row) => ({ x: row.date, y: row.headCm })) },
            ]}
          />
        </div>
      </div>
      <form
        className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5 sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(() => careApi.addGrowth(patientId, { date: form.date, weightKg: value(form.weight), heightCm: value(form.height), headCm: value(form.head) }), {
            onSuccess: () => setForm({ date: care.today, weight: "", height: "", head: "" }),
          });
        }}
      >
        <label className={labelClass}>
          Date
          <Input type="date" max={care.today} value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} required />
        </label>
        <label className={labelClass}>
          Weight kg
          <Input inputMode="decimal" placeholder="8.2" value={form.weight} onChange={(event) => setForm({ ...form, weight: event.target.value })} />
        </label>
        <label className={labelClass}>
          Height cm
          <Input inputMode="decimal" placeholder="72" value={form.height} onChange={(event) => setForm({ ...form, height: event.target.value })} />
        </label>
        <label className={labelClass}>
          Head cm
          <Input inputMode="decimal" placeholder="45" value={form.head} onChange={(event) => setForm({ ...form, head: event.target.value })} />
        </label>
        <Button type="submit" className="col-span-2 h-10 rounded-xl sm:col-span-1" disabled={save.isPending || (!form.weight && !form.height && !form.head)}>
          <Plus className="size-4" />
          Add
        </Button>
      </form>
      {growth.length ? (
        <ul className="mt-3 divide-y divide-border/60 rounded-xl border border-border/70 text-sm">
          {[...growth].reverse().slice(0, 6).map((row) => (
            <li key={row.date} className="flex items-center gap-3 px-3 py-2">
              <span className="w-24 shrink-0 text-xs text-muted-foreground">{dateLabel(row.date)}</span>
              <span className="min-w-0 flex-1 truncate tabular-nums">
                {[row.weightKg != null ? `${row.weightKg} kg` : null, row.heightCm != null ? `${row.heightCm} cm` : null, row.headCm != null ? `head ${row.headCm} cm` : null].filter(Boolean).join(" · ")}
              </span>
              <button type="button" aria-label="Remove" className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => save.mutate(() => careApi.removeGrowth(patientId, row.date))}>
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// --- Pregnancy -------------------------------------------------------------------------------

const SCAN_STYLE = {
  done: "bg-success/10 text-success",
  now: "bg-warning/15 text-warning",
  missed: "bg-destructive/10 text-destructive",
  upcoming: "bg-muted text-muted-foreground",
} as const;

function PregnancyPanel({ patientId, care }: { patientId: string; care: PatientCare }) {
  const save = useCareSave(patientId);
  const pregnancy = care.pregnancy;
  if (!pregnancy) {
    return (
      <StartForm
        label="First day of last period (LMP)"
        hint="Due date, week of pregnancy and the scan windows are worked out from this."
        button="Start pregnancy record"
        max={care.today}
        busy={save.isPending}
        onSubmit={(lmp) => save.mutate(() => careApi.setPregnancy(patientId, { lmp }))}
      />
    );
  }
  const progress = Math.min(100, Math.round(((pregnancy.weeks * 7 + pregnancy.days) / 280) * 100));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Pregnancy" value={`${pregnancy.weeks} weeks ${pregnancy.days} days`} />
        <Stat label="Due date (EDD)" value={dateLabel(pregnancy.edd)} tone="good" />
        <Stat label="Trimester" value={pregnancy.trimester === 1 ? "First" : pregnancy.trimester === 2 ? "Second" : "Third"} />
        <Stat label="Days to go" value={pregnancy.daysToGo >= 0 ? pregnancy.daysToGo : `${-pregnancy.daysToGo} past due`} tone={pregnancy.daysToGo < 0 ? "warn" : undefined} />
      </div>
      <div>
        <div className="h-2.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
          <span>LMP {shortDate(pregnancy.lmp)}</span>
          <span>14 w</span>
          <span>28 w</span>
          <span>EDD {shortDate(pregnancy.edd)}</span>
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold">Scans and tests</p>
        <ul className="divide-y divide-border/60 rounded-xl border border-border/70">
          {pregnancy.scans.map((scan) => (
            <li key={scan.code} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{scan.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  {scan.weeks} · {shortDate(scan.from)} – {shortDate(scan.to)}
                </p>
              </div>
              <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", SCAN_STYLE[scan.status])}>
                {scan.status === "done" && scan.doneOn ? `Done ${shortDate(scan.doneOn)}` : scan.status === "now" ? "Due now" : scan.status}
              </span>
              {scan.status === "done" ? (
                <button type="button" aria-label="Undo" className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted" onClick={() => save.mutate(() => careApi.setScan(patientId, scan.code, null))}>
                  <Undo2 className="size-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-primary/30 bg-primary/5 px-2.5 text-xs font-semibold text-primary hover:bg-primary/10"
                  onClick={() => save.mutate(() => careApi.setScan(patientId, scan.code, care.today))}
                >
                  <Check className="size-3.5" />
                  Done today
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="rounded-xl"
          onClick={() => {
            if (window.confirm("Close this pregnancy record (delivered or ended)? Reminders stop.")) save.mutate(() => careApi.setPregnancy(patientId, { lmp: pregnancy.lmp, closed: true }));
          }}
        >
          Close record
        </Button>
      </div>
    </div>
  );
}

// --- Home readings ----------------------------------------------------------------------------

type ReadingTab = "bp" | "sugar" | "weight";

function ReadingsPanel({ patientId, care }: { patientId: string; care: PatientCare }) {
  const save = useCareSave(patientId);
  const [kind, setKind] = useState<ReadingTab>("bp");
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [label, setLabel] = useState<"fasting" | "after food" | "random">("fasting");
  const rows = care.readings.filter((row) => row.kind === kind);
  // The full time: several readings on one day are separate points.
  const day = (row: HomeReading) => row.at;
  const counts = { bp: care.readings.filter((row) => row.kind === "bp").length, sugar: care.readings.filter((row) => row.kind === "sugar").length, weight: care.readings.filter((row) => row.kind === "weight").length };
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-primary/5 px-3 py-2 text-xs text-foreground/80">
        Patients can send readings on the clinic WhatsApp, like <b>BP 130/85</b>, <b>Fasting 110</b>, <b>PP 160</b> or <b>Weight 72</b>. They land here; a worrying one also goes to the desk inbox.
      </p>
      <Segmented
        label="Reading"
        value={kind}
        onChange={(value) => {
          setKind(value);
          setFirst("");
          setSecond("");
        }}
        options={[
          { value: "bp", label: "BP", count: counts.bp },
          { value: "sugar", label: "Sugar", count: counts.sugar },
          { value: "weight", label: "Weight", count: counts.weight },
        ]}
      />
      <div className="rounded-xl border border-border/70 p-3">
        {kind === "bp" ? (
          <LineChart
            band={{ from: 80, to: 130, label: "Usual range" }}
            series={[
              { name: "Systolic", color: "var(--color-chart-5)", points: rows.map((row) => ({ x: day(row), y: row.value })) },
              { name: "Diastolic", color: "var(--color-chart-3)", points: rows.map((row) => ({ x: day(row), y: row.value2 })) },
            ]}
          />
        ) : kind === "sugar" ? (
          <LineChart
            band={{ from: 70, to: 140, label: "Usual range" }}
            series={[
              { name: "Fasting", color: "var(--color-chart-1)", points: rows.filter((row) => row.label === "fasting").map((row) => ({ x: day(row), y: row.value })) },
              { name: "After food / random", color: "var(--color-chart-4)", dashed: true, points: rows.filter((row) => row.label !== "fasting").map((row) => ({ x: day(row), y: row.value })) },
            ]}
          />
        ) : (
          <LineChart unit=" kg" series={[{ name: "Weight", color: "var(--color-chart-2)", points: rows.map((row) => ({ x: day(row), y: row.value })) }]} />
        )}
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const value = Number(first);
          if (!value) return;
          save.mutate(
            () => careApi.addReading(patientId, { kind, value, value2: kind === "bp" ? Number(second) || null : null, label: kind === "sugar" ? label : null }),
            { onSuccess: () => (setFirst(""), setSecond("")) },
          );
        }}
      >
        <label className={cn(labelClass, "w-28")}>
          {kind === "bp" ? "Systolic" : kind === "sugar" ? "mg/dL" : "kg"}
          <Input inputMode="decimal" value={first} onChange={(event) => setFirst(event.target.value)} placeholder={kind === "bp" ? "130" : kind === "sugar" ? "110" : "72"} />
        </label>
        {kind === "bp" ? (
          <label className={cn(labelClass, "w-28")}>
            Diastolic
            <Input inputMode="numeric" value={second} onChange={(event) => setSecond(event.target.value)} placeholder="85" />
          </label>
        ) : null}
        {kind === "sugar" ? (
          <Segmented
            label="When"
            value={label}
            onChange={setLabel}
            options={[
              { value: "fasting", label: "Fasting" },
              { value: "after food", label: "After food" },
              { value: "random", label: "Random" },
            ]}
          />
        ) : null}
        <Button type="submit" className="h-10 rounded-xl" disabled={!first || (kind === "bp" && !second) || save.isPending}>
          <Plus className="size-4" />
          Add reading
        </Button>
      </form>
      {rows.length ? (
        <ul className="divide-y divide-border/60 rounded-xl border border-border/70 text-sm">
          {[...rows].reverse().slice(0, 8).map((row) => (
            <li key={row.id} className="flex items-center gap-3 px-3 py-2">
              <span className="w-28 shrink-0 text-xs text-muted-foreground">
                {new Date(row.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}
              </span>
              <span className={cn("min-w-0 flex-1 truncate font-semibold tabular-nums", row.high && "text-destructive")}>
                {row.kind === "bp" ? `${row.value}/${row.value2}` : row.value}
                {row.label ? <span className="ml-1 text-xs font-normal text-muted-foreground">{row.label}</span> : null}
              </span>
              <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", row.source === "whatsapp" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground")}>
                {row.source === "whatsapp" ? "WhatsApp" : "Desk"}
              </span>
              <button type="button" aria-label="Remove reading" className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive" onClick={() => save.mutate(() => careApi.removeReading(patientId, row.id))}>
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// --- Treatment plans --------------------------------------------------------------------------

function PlansPanel({ patientId, care }: { patientId: string; care: PatientCare }) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ title: "", sittings: "3", fee: "", advance: "", next: "" });
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: careKey(patientId) }), queryClient.invalidateQueries({ queryKey: ["treatment-plans"] })]);
  const create = useMutation({
    mutationFn: () =>
      careApi.createPlan(patientId, {
        title: form.title,
        totalSittings: Number(form.sittings) || 1,
        fee: Number(form.fee) || 0,
        advance: Number(form.advance) || 0,
        nextDate: form.next || null,
      }),
    onSuccess: async () => {
      setAdding(false);
      setForm({ title: "", sittings: "3", fee: "", advance: "", next: "" });
      await refresh();
      toast.success("Treatment plan saved.");
    },
    onError: (error) => toast.error(errorText(error)),
  });
  return (
    <div className="space-y-3">
      {care.plans.length === 0 && !adding ? (
        <EmptyNote icon={CalendarCheck2} title="No treatment plan" hint="For work done over several sittings: root canal, braces, physiotherapy, laser, a homeopathy course." />
      ) : null}
      {care.plans.map((plan) => (
        <PlanCard key={plan.id} plan={plan} today={care.today} onChanged={refresh} />
      ))}
      {adding ? (
        <form
          className="grid gap-2 rounded-2xl border border-primary/30 bg-primary/[0.03] p-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
        >
          <label className={cn(labelClass, "sm:col-span-2")}>
            Treatment
            <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Root canal, lower left molar" required />
          </label>
          <label className={labelClass}>
            Sittings
            <Input inputMode="numeric" value={form.sittings} onChange={(event) => setForm({ ...form, sittings: event.target.value })} required />
          </label>
          <label className={labelClass}>
            Total fee ₹
            <Input inputMode="numeric" value={form.fee} onChange={(event) => setForm({ ...form, fee: event.target.value })} placeholder="6000" />
          </label>
          <label className={labelClass}>
            Advance paid ₹
            <Input inputMode="numeric" value={form.advance} onChange={(event) => setForm({ ...form, advance: event.target.value })} placeholder="0" />
          </label>
          <label className={labelClass}>
            First sitting
            <Input type="date" min={care.today} value={form.next} onChange={(event) => setForm({ ...form, next: event.target.value })} />
          </label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="submit" className="rounded-xl" disabled={create.isPending || !form.title.trim()}>
              Save plan
            </Button>
          </div>
        </form>
      ) : (
        <Button type="button" variant="outline" className="w-full rounded-xl" onClick={() => setAdding(true)}>
          <Plus className="size-4" />
          New treatment plan
        </Button>
      )}
    </div>
  );
}

export function PlanCard({ plan, today, onChanged, showPatient = false }: { plan: TreatmentPlan; today: string; onChanged: () => unknown; showPatient?: boolean }) {
  const [open, setOpen] = useState(false);
  const [paid, setPaid] = useState("");
  const [next, setNext] = useState("");
  const sitting = useMutation({
    mutationFn: () => careApi.addSitting(plan.id, { date: today, paid: Number(paid) || 0, nextDate: next || null }),
    onSuccess: async (result) => {
      setOpen(false);
      setPaid("");
      setNext("");
      await onChanged();
      toast.success(result.status === "done" ? "Last sitting done. Plan complete." : "Sitting recorded.");
    },
    onError: (error) => toast.error(errorText(error)),
  });
  const stop = useMutation({
    mutationFn: () => careApi.updatePlan(plan.id, { status: "stopped" }),
    onSuccess: () => onChanged(),
    onError: (error) => toast.error(errorText(error)),
  });
  const percent = Math.round((plan.done / plan.totalSittings) * 100);
  return (
    <div className={cn("rounded-2xl border p-3.5", plan.status === "active" ? "border-border/70" : "border-border/50 bg-muted/30")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{plan.title}</p>
          <p className="text-xs text-muted-foreground">
            {showPatient ? `${plan.patientName} · ` : ""}
            {plan.status === "active" ? (plan.nextDate ? `Next sitting ${dateLabel(plan.nextDate)}` : "Next sitting not set") : plan.status === "done" ? "Completed" : "Stopped"}
          </p>
        </div>
        <div className="text-right">
          <p className={cn("text-sm font-bold tabular-nums", plan.balance > 0 ? "text-warning" : "text-success")}>{plan.balance > 0 ? `${rupees(plan.balance)} due` : "Paid"}</p>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {rupees(plan.paid)} of {rupees(plan.fee)}
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <span className="text-xs font-semibold tabular-nums text-muted-foreground">
          {plan.done}/{plan.totalSittings}
        </span>
      </div>
      {plan.status === "active" ? (
        open ? (
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              sitting.mutate();
            }}
          >
            <label className={cn(labelClass, "w-32")}>
              Paid today ₹
              <Input inputMode="numeric" value={paid} onChange={(event) => setPaid(event.target.value)} placeholder="0" />
            </label>
            {plan.done + 1 < plan.totalSittings ? (
              <label className={cn(labelClass, "w-40")}>
                Next sitting
                <Input type="date" min={today} value={next} onChange={(event) => setNext(event.target.value)} />
              </label>
            ) : null}
            <Button type="submit" className="h-10 rounded-xl" disabled={sitting.isPending}>
              Save sitting {plan.done + 1}
            </Button>
            <Button type="button" variant="ghost" className="h-10 rounded-xl" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </form>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" className="rounded-xl" onClick={() => setOpen(true)}>
              <Check className="size-3.5" />
              Sitting {plan.done + 1} done
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="rounded-xl text-muted-foreground"
              disabled={stop.isPending}
              onClick={() => {
                if (window.confirm(`Stop "${plan.title}"? The record is kept.`)) stop.mutate();
              }}
            >
              Stop plan
            </Button>
          </div>
        )
      ) : null}
    </div>
  );
}

// --- Membership -------------------------------------------------------------------------------

function MembershipPanel({ patientId }: { patientId: string }) {
  const queryClient = useQueryClient();
  const memberships = useQuery(patientMembershipsQuery(patientId));
  const packages = useQuery(packagesQuery);
  const [packageId, setPackageId] = useState("");
  const [mode, setMode] = useState<"cash" | "upi" | "card" | "other">("upi");
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["patient-memberships", patientId] }), queryClient.invalidateQueries({ queryKey: ["packages"] })]);
  const sell = useMutation({
    mutationFn: () => opsApi.sell({ packageId, patientId, memberNames: [], paidMode: mode }),
    onSuccess: async () => {
      setPackageId("");
      await refresh();
      toast.success("Membership started. Add family names on the Packages page.");
    },
    onError: (error) => toast.error(errorText(error)),
  });
  const use = useMutation({
    mutationFn: (input: { id: string; name: string }) => opsApi.useVisit(input.id, input.name),
    onSuccess: async () => {
      await refresh();
      toast.success("Visit ticked off the card.");
    },
    onError: (error) => toast.error(errorText(error)),
  });
  const active = (packages.data?.packages ?? []).filter((row) => row.active);
  return (
    <div className="space-y-3">
      {(memberships.data?.memberships ?? []).map((card) => (
        <div key={card.id} className="rounded-2xl border border-border/70 p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Boxes className="size-4 text-primary" />
                {card.packageName}
              </p>
              <p className="text-xs text-muted-foreground">
                {dateLabel(card.startsOn)} – {dateLabel(card.endsOn)} · {card.memberNames.join(", ")}
              </p>
            </div>
            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", card.state === "active" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground")}>
              {card.state === "active" ? (card.left == null ? "Unlimited visits" : `${card.left} visits left`) : card.state.replace("_", " ")}
            </span>
          </div>
          {card.state === "active" ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {card.memberNames.map((name) => (
                <Button key={name} type="button" size="sm" variant="outline" className="rounded-xl" disabled={use.isPending} onClick={() => use.mutate({ id: card.id, name })}>
                  <Check className="size-3.5" />
                  Visit for {name}
                </Button>
              ))}
            </div>
          ) : null}
        </div>
      ))}
      {memberships.data && memberships.data.memberships.length === 0 ? <EmptyNote icon={Boxes} title="No membership" hint="Sell a package to give this patient (or family) prepaid visits and a discount." /> : null}
      {active.length ? (
        <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-dashed border-border p-3">
          <label className={cn(labelClass, "min-w-48 flex-1")}>
            Sell a package
            <select className="h-10 rounded-xl border border-input bg-card px-3 text-sm" value={packageId} onChange={(event) => setPackageId(event.target.value)}>
              <option value="">Pick a package</option>
              {active.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name} · {rupees(row.price)}
                </option>
              ))}
            </select>
          </label>
          <Segmented
            label="Paid by"
            value={mode}
            onChange={setMode}
            options={[
              { value: "upi", label: "UPI" },
              { value: "cash", label: "Cash" },
              { value: "card", label: "Card" },
            ]}
          />
          <Button type="button" className="h-10 rounded-xl" disabled={!packageId || sell.isPending} onClick={() => sell.mutate()}>
            Sell
          </Button>
        </div>
      ) : packages.data ? (
        <p className="text-xs text-muted-foreground">The owner creates packages on the Packages page.</p>
      ) : null}
    </div>
  );
}

