"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { assignCollector, labTeamQuery, labVisitsQuery, markOnTheWay, setSampleStatus, uploadLabReport, type LabVisit, type SampleStatus } from "@/api/lab/lab.api";
import { updateAppointmentPayment } from "@/api/queue/queue.api";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { useClinicToday } from "@/lib/clinic-clock";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bike, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, FileUp, FlaskConical, Home, Lock, MapPin, Plus, RotateCcw, Wallet } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";

const STEPS: Array<{ id: SampleStatus; label: string }> = [
  { id: "booked", label: "Booked" },
  { id: "collected", label: "Sample taken" },
  { id: "processing", label: "Processing" },
  { id: "ready", label: "Report sent" },
];

type Filter = "all" | "mine" | "home" | "lab" | "pending" | "ready";

/**
 * The lab's day: every booking with its tests, where the sample is taken (with the home address and
 * a map link), and one button for the next step. Uploading the PDF sends the report on WhatsApp.
 */
export function LabDeskScreen() {
  const session = useQuery(sessionQuery);
  const timezone = session.data?.clinic?.timezone || "Asia/Kolkata";
  const today = useClinicToday(timezone);
  const [date, setDate] = useState(today);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const visits = useQuery(labVisitsQuery(date));
  const me = session.data?.id;
  const homeAllowed = session.data?.clinic?.allowHomeCollection === true;
  // Search by name, phone, queue number or test.
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (visits.data ?? [])
      .filter((row) => row.status !== "cancelled")
      .filter((row) =>
        !q ||
        row.patientName.toLowerCase().includes(q) ||
        String(row.tokenNo) === q.replace("#", "") ||
        (row.phoneMasked ?? "").replace(/\D/g, "").endsWith(q.replace(/\D/g, "") || "~") ||
        row.lab.tests.some((test) => test.name.toLowerCase().includes(q)),
      );
  }, [visits.data, search]);
  const counts = {
    all: rows.length,
    mine: rows.filter((row) => row.lab.assignedTo?.staffId === me).length,
    home: rows.filter((row) => row.lab.collection === "home").length,
    lab: rows.filter((row) => row.lab.collection === "lab").length,
    pending: rows.filter((row) => row.lab.sampleStatus !== "ready").length,
    ready: rows.filter((row) => row.lab.sampleStatus === "ready").length,
  };
  const shown = rows.filter((row) =>
    filter === "mine" ? row.lab.assignedTo?.staffId === me : filter === "home" ? row.lab.collection === "home" : filter === "lab" ? row.lab.collection === "lab" : filter === "pending" ? row.lab.sampleStatus !== "ready" : filter === "ready" ? row.lab.sampleStatus === "ready" : true,
  );
  const collected = rows.filter((row) => row.paymentStatus === "paid").reduce((sum, row) => sum + row.total, 0);
  const bookingUrl = session.data?.clinic?.bookingPageUrl;

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1 text-xs">
          <button type="button" aria-label="Previous day" className="grid size-8 place-items-center rounded-lg hover:bg-muted" onClick={() => setDate(addDays(date, -1))}>
            <ChevronLeft className="size-4" />
          </button>
          <input type="date" className="bg-transparent px-1 text-xs font-bold outline-none" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Date" />
          <button type="button" aria-label="Next day" className="grid size-8 place-items-center rounded-lg hover:bg-muted" onClick={() => setDate(addDays(date, 1))}>
            <ChevronRight className="size-4" />
          </button>
          {date !== today ? (
            <button type="button" className="rounded-lg px-2 py-1 font-semibold text-primary hover:bg-primary/10" onClick={() => setDate(today)}>
              Today
            </button>
          ) : null}
        </div>
        {bookingUrl ? (
          <Button render={<a href={bookingUrl} target="_blank" rel="noreferrer" />} nativeButton={false} size="sm" className="gap-1.5">
            <Plus className="size-4" /> New booking
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Kpi label="Bookings" value={String(counts.all)} />
        <Kpi label="Home collections" value={String(counts.home)} />
        <Kpi label="Reports pending" value={String(counts.pending)} tone={counts.pending ? "warn" : undefined} />
        <Kpi label="Collected" value={`₹${collected.toLocaleString("en-IN")}`} tone="good" />
      </div>

      {!homeAllowed ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground">
          <Lock className="size-3.5 shrink-0" />
          <span className="min-w-0 flex-1">
            Starter takes lab visits only. Home collection, sending a collector and the &ldquo;on the way&rdquo; message come with Pro.
          </span>
          <Link href="/app/settings#plan" className="font-semibold text-primary hover:underline">
            See plans
          </Link>
        </div>
      ) : null}

      <SearchInput className="flex-none" value={search} onChange={setSearch} placeholder="Search name, last 4 digits of phone, queue number or test" />

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter">
        {(
          [
            ["all", "All"],
            ...(homeAllowed ? ([["mine", "My collections"]] as const) : []),
            ["home", "Home collection"],
            ["lab", "At the lab"],
            ["pending", "Report pending"],
            ["ready", "Report sent"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            onClick={() => setFilter(id)}
            className={cn("rounded-full border px-3 py-1.5 text-xs font-semibold", filter === id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground")}
          >
            {label} <span className="tabular-nums opacity-80">{counts[id]}</span>
          </button>
        ))}
      </div>

      {visits.isPending ? (
        <div className="grid gap-2">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <FlaskConical className="size-8 text-primary" />
          <p className="mt-3 text-sm font-semibold">No bookings here</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">Patients book from your WhatsApp link or booking page. Share it on your board, visiting card and with clinics nearby.</p>
        </div>
      ) : (
        <ul className="grid gap-2">
          {shown.map((row) => (
            <VisitCard key={row.id} row={row} bookingUrl={bookingUrl} homeAllowed={homeAllowed} />
          ))}
        </ul>
      )}
    </Page>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: "good" | "warn" }) {
  return (
    <div className={cn("rounded-2xl border px-3.5 py-3", tone === "warn" ? "border-warning/30 bg-warning/10" : tone === "good" ? "border-success/25 bg-success/[0.07]" : "border-border bg-card")}>
      <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

function VisitCard({ row, bookingUrl, homeAllowed }: { row: LabVisit; bookingUrl?: string; homeAllowed: boolean }) {
  const queryClient = useQueryClient();
  const team = useQuery({ ...labTeamQuery, enabled: homeAllowed && row.lab.collection === "home" });
  const [payMode, setPayMode] = useState<"cash" | "upi" | "card">("cash");
  const pay = useMutation({
    mutationFn: () => updateAppointmentPayment(row.id, { consultationFee: row.total, paymentStatus: "paid", paymentMode: payMode }),
    onSuccess: async () => {
      toast.success(`₹${row.total.toLocaleString("en-IN")} marked paid.`);
      await refresh();
    },
    onError: (error) => toast.error(error),
  });
  const assign = useMutation({
    mutationFn: (staffId: string | null) => assignCollector(row.id, staffId),
    onSuccess: async () => refresh(),
    onError: (error) => toast.error(error),
  });
  const onTheWay = useMutation({
    mutationFn: () => markOnTheWay(row.id),
    onSuccess: async () => {
      toast.success("The patient is told the collector is on the way.");
      await refresh();
    },
    onError: (error) => toast.error(error),
  });
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["lab-visits"] });
  const status = useMutation({
    mutationFn: (next: "collected" | "processing") => setSampleStatus(row.id, next),
    onSuccess: async (_result, next) => {
      toast.success(next === "collected" ? "Sample taken. The patient is told on WhatsApp." : "Marked processing.");
      await refresh();
    },
    onError: (error) => toast.error(error),
  });
  const upload = useMutation({
    mutationFn: (picked: File) => uploadLabReport(row.id, picked),
    onSuccess: async () => {
      toast.success("Report sent to the patient on WhatsApp.");
      await refresh();
    },
    onError: (error) => toast.error(error),
  });
  const step = STEPS.findIndex((item) => item.id === row.lab.sampleStatus);
  const home = row.lab.collection === "home";
  const mapUrl = row.lab.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${row.lab.address.line} ${row.lab.address.pincode}`)}` : null;

  return (
    <li className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 font-mono text-sm font-bold text-primary">#{row.tokenNo}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{row.patientName}</p>
            <p className="text-[11px] text-muted-foreground">
              {[row.age != null ? `${row.age} y` : null, row.gender, row.phoneMasked].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1", home ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
            {home ? <Home className="size-3" /> : <FlaskConical className="size-3" />} {home ? "Home collection" : "At the lab"}
          </span>
          <span className="rounded-full bg-muted px-2.5 py-1">{row.timeSlot ? row.timeSlot.split(" - ")[0] : "Queue"}</span>
          <span className={cn("rounded-full px-2.5 py-1", row.paymentStatus === "paid" ? "bg-success/10 text-success" : "bg-warning/10 text-warning")}>
            ₹{row.total.toLocaleString("en-IN")} {row.paymentStatus === "paid" ? "paid" : "due"}
          </span>
        </div>
      </div>

      <p className="mt-3 text-xs">
        <span className="font-semibold">Tests:</span> {row.lab.tests.map((test) => test.name).join(", ")}
        {row.lab.fastingHours > 0 ? <span className="ml-2 rounded-full bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-700">Fasting {row.lab.fastingHours} h</span> : null}
      </p>
      {home && row.lab.address ? (
        <p className="mt-1.5 flex items-start gap-1.5 text-xs text-muted-foreground">
          <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>
            {row.lab.address.line}, {row.lab.address.pincode}
            {row.lab.address.landmark ? ` · ${row.lab.address.landmark}` : ""}
            {mapUrl ? (
              <a href={mapUrl} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-0.5 font-semibold text-primary hover:underline">
                Map <ExternalLink className="size-3" />
              </a>
            ) : null}
          </span>
        </p>
      ) : null}

      {home && homeAllowed && row.lab.sampleStatus === "booked" ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-muted/30 px-3 py-2">
          <Bike className="size-4 text-primary" />
          <span className="text-xs font-semibold">Collector</span>
          <Select
            variant="compact"
            aria-label={`Who collects from ${row.patientName}`}
            value={row.lab.assignedTo?.staffId ?? ""}
            onChange={(event) => assign.mutate(event.target.value || null)}
          >
            <option value="">Not assigned</option>
            {(team.data ?? []).map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </Select>
          {row.lab.assignedTo ? (
            row.lab.onTheWayAt ? (
              <span className="text-xs font-semibold text-primary">On the way · patient told</span>
            ) : (
              <Button size="sm" variant="outline" loading={onTheWay.isPending} onClick={() => onTheWay.mutate()}>
                On the way
              </Button>
            )
          ) : null}
        </div>
      ) : null}

      {row.paymentStatus !== "paid" && row.total > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Wallet className="size-4 text-warning" />
          <span className="text-xs font-semibold">₹{row.total.toLocaleString("en-IN")} to collect</span>
          <div className="inline-flex rounded-lg border border-border p-0.5 text-[11px] font-semibold">
            {(["cash", "upi", "card"] as const).map((mode) => (
              <button key={mode} type="button" aria-pressed={payMode === mode} onClick={() => setPayMode(mode)} className={cn("rounded-md px-2 py-1 uppercase", payMode === mode ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>
                {mode}
              </button>
            ))}
          </div>
          <Button size="sm" variant="outline" loading={pay.isPending} onClick={() => pay.mutate()}>
            Mark paid
          </Button>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-3">
        <ol className="flex flex-wrap items-center gap-1.5 text-[11px]" aria-label="Sample progress">
          {STEPS.map((item, index) => (
            <li key={item.id} className={cn("flex items-center gap-1 rounded-full px-2 py-1", index <= step ? "bg-primary/10 font-semibold text-primary" : "text-muted-foreground")}>
              {index < step || item.id === "ready" && step === 3 ? <CheckCircle2 className="size-3" /> : <span className="size-1.5 rounded-full bg-current" />}
              {item.label}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2">
          {row.lab.sampleStatus === "booked" ? (
            <Button size="sm" loading={status.isPending} onClick={() => status.mutate("collected")}>
              {home ? "Sample collected at home" : "Sample taken"}
            </Button>
          ) : null}
          {row.lab.sampleStatus === "collected" ? (
            <Button size="sm" variant="outline" loading={status.isPending} onClick={() => status.mutate("processing")}>
              Processing
            </Button>
          ) : null}
          {row.lab.sampleStatus !== "ready" ? (
            <>
              <input
                ref={file}
                type="file"
                accept="application/pdf"
                className="sr-only"
                aria-label={`Report PDF for ${row.patientName}`}
                onChange={(event) => {
                  const picked = event.target.files?.[0];
                  event.target.value = "";
                  if (!picked) return;
                  if (picked.type !== "application/pdf") return void toast.error("Choose the report as a PDF file.");
                  if (picked.size > 8 * 1024 * 1024) return void toast.error("The PDF is larger than 8 MB. Please save a smaller file.");
                  upload.mutate(picked);
                }}
              />
              <Button size="sm" variant={row.lab.sampleStatus === "booked" ? "outline" : "default"} loading={upload.isPending} onClick={() => file.current?.click()} className="gap-1.5">
                <FileUp className="size-3.5" /> Upload report
              </Button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
              <CheckCircle2 className="size-4" /> Report sent on WhatsApp
            </span>
          )}
          {bookingUrl ? (
            <Button
              size="sm"
              variant="ghost"
              className="gap-1"
              render={<a href={`${bookingUrl}?tests=${row.lab.tests.map((test) => test.id).join(",")}`} target="_blank" rel="noreferrer" />}
              nativeButton={false}
              title="Book the same tests again for another day"
            >
              <RotateCcw className="size-3.5" /> Book again
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function LabTestsLink() {
  return (
    <Link href="/app/lab/tests" className="text-xs font-semibold text-primary hover:underline">
      Manage tests
    </Link>
  );
}
