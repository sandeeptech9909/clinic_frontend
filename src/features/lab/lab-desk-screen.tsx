"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import {
  assignCollector,
  giveLabDiscount,
  labFieldQuery,
  labHandover,
  labTeamQuery,
  labVisitsQuery,
  markLabPaid,
  markOnTheWay,
  markReached,
  setLabReferral,
  setSampleStatus,
  uploadLabReport,
  type LabField,
  type LabVisit,
  type SampleStatus,
} from "@/api/lab/lab.api";
import { downloadInvoicePdf, sendReceipt } from "@/api/queue/queue.api";
import { ApiError } from "@/api/client";
import { toastReceiptResult } from "@/lib/receipt-toast";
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
import { Bike, Building2, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, FileText, FileUp, FlaskConical, Home, Lock, MapPin, MessageCircle, Navigation, Percent, Plus, Printer, RotateCcw, Stethoscope, Wallet } from "lucide-react";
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
        <div className="flex flex-wrap items-center gap-2">
          {homeAllowed ? (
            <Button render={<Link href="/collect" />} nativeButton={false} size="sm" variant="outline" className="gap-1.5">
              <Bike className="size-4" /> My collections
            </Button>
          ) : null}
          {bookingUrl ? (
            <Button render={<a href={bookingUrl} target="_blank" rel="noreferrer" />} nativeButton={false} size="sm" className="gap-1.5">
              <Plus className="size-4" /> New booking
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Kpi label="Bookings" value={String(counts.all)} />
        <Kpi label="Home collections" value={String(counts.home)} />
        <Kpi label="Reports pending" value={String(counts.pending)} tone={counts.pending ? "warn" : undefined} />
        <Kpi label="Collected" value={`₹${collected.toLocaleString("en-IN")}`} tone="good" />
      </div>

      {homeAllowed ? <FieldBoard date={date} /> : null}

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
            <VisitCard key={row.id} row={row} bookingUrl={bookingUrl} homeAllowed={homeAllowed} clinic={session.data?.clinic} />
          ))}
        </ul>
      )}
    </Page>
  );
}

const FIELD_STATE: Record<LabField["people"][number]["state"], { label: string; tone: string }> = {
  at_lab: { label: "At the lab", tone: "bg-muted text-muted-foreground" },
  on_the_way: { label: "On the way", tone: "bg-primary/10 text-primary" },
  at_patient: { label: "At the patient's home", tone: "bg-amber-500/15 text-amber-700" },
  returning: { label: "Coming back with samples", tone: "bg-success/10 text-success" },
};

const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "");

/**
 * Where the team is right now: who is at the lab, who is on the way and to whom, who is at a
 * patient's home, and who is coming back with samples and cash. Reception takes them in here.
 */
export function FieldBoard({ date }: { date: string }) {
  const queryClient = useQueryClient();
  const field = useQuery(labFieldQuery(date));
  const handover = useMutation({
    mutationFn: (staffId: string) => labHandover(date, staffId),
    onSuccess: async (result) => {
      toast.success(result.samples || result.cash ? `Taken in: ${result.samples} samples${result.cash ? ` and ₹${result.cash.toLocaleString("en-IN")} cash` : ""}.` : "Nothing to take in.");
      await queryClient.invalidateQueries({ queryKey: ["lab-field"] });
      await queryClient.invalidateQueries({ queryKey: ["lab-visits"] });
    },
    onError: (error) => toast.error(error),
  });
  const people = field.data?.people ?? [];
  if (!field.data || (field.data.homeVisits === 0 && people.length === 0)) return null;
  return (
    <section className="rounded-2xl border border-border bg-card" aria-label="Collectors">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <Bike className="size-4 text-primary" /> Collectors
        </h2>
        {field.data.unassigned > 0 ? (
          <span className="rounded-full bg-warning/10 px-2.5 py-1 text-[11px] font-semibold text-warning">
            {field.data.unassigned} home {field.data.unassigned === 1 ? "visit" : "visits"} not assigned
          </span>
        ) : (
          <span className="text-[11px] text-muted-foreground">Every home visit has a collector</span>
        )}
      </div>
      {people.length === 0 ? (
        <p className="px-4 py-4 text-xs text-muted-foreground">
          Add collectors in{" "}
          <Link href="/app/team" className="font-semibold text-primary hover:underline">
            Team
          </Link>
          , then choose one on each home visit below.
        </p>
      ) : (
        <ul className="grid sm:grid-cols-2">
          {people.map((person) => {
            const state = FIELD_STATE[person.state];
            return (
              <li key={person.staffId} className="flex flex-col gap-1.5 border-t border-border/60 px-4 py-3 first:border-t-0 sm:odd:border-r sm:[&:nth-child(2)]:border-t-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold">{person.name}</p>
                  <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", state.tone)}>
                    {person.state === "at_lab" ? <Building2 className="size-3" /> : person.state === "at_patient" ? <Home className="size-3" /> : <Navigation className="size-3" />}
                    {state.label}
                    {person.since && person.state !== "at_lab" ? ` · ${clock(person.since)}` : ""}
                  </span>
                </div>
                {person.current ? (
                  <p className="text-xs">
                    {person.state === "at_patient" ? "With" : "Going to"} <span className="font-semibold">{person.current.patientName}</span>
                    {person.current.area ? <span className="text-muted-foreground"> · {person.current.area}</span> : null}
                  </p>
                ) : null}
                <p className="text-[11px] text-muted-foreground">
                  {person.collected} of {person.assigned} collected
                  {person.next.length ? ` · next: ${person.next[0]!.patientName}${person.next[0]!.timeSlot ? ` at ${person.next[0]!.timeSlot.split(" - ")[0]}` : ""}` : ""}
                </p>
                {person.samplesWithThem || person.cashWithThem ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-success/5 px-2.5 py-1.5">
                    <span className="text-[11px] font-semibold">
                      Has {person.samplesWithThem} {person.samplesWithThem === 1 ? "sample" : "samples"}
                      {person.cashWithThem ? ` · ₹${person.cashWithThem.toLocaleString("en-IN")} cash` : ""}
                    </span>
                    <Button size="xs" variant="outline" loading={handover.isPending && handover.variables === person.staffId} onClick={() => handover.mutate(person.staffId)}>
                      Take in at lab
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type ReceiptClinic = {
  name: string;
  address?: string | null;
  phone?: string | null;
  gstin?: string | null;
} | null | undefined;

/** A printable receipt for one visit (the browser's print, or Save as PDF). */
function printReceipt(row: LabVisit, clinic: ReceiptClinic) {
  const win = window.open("", "_blank", "width=480,height=720");
  if (!win) {
    toast.error("Allow pop-ups to print the receipt.");
    return;
  }
  const esc = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
  const money = (value: number) => `₹${value.toLocaleString("en-IN")}`;
  const lines = row.lab.tests
    .map((test) => `<tr><td>${esc(test.name)}${test.includes?.length ? `<div class="sub">${esc(test.includes.join(", "))}</div>` : ""}</td><td class="r">${money(test.price)}</td></tr>`)
    .join("");
  const extra = [
    row.lab.homeCharge ? `<tr><td>Home collection</td><td class="r">${money(row.lab.homeCharge)}</td></tr>` : "",
    row.lab.discount ? `<tr><td>Discount (${esc(row.lab.discount.reason)})</td><td class="r">- ${money(row.lab.discount.amount)}</td></tr>` : "",
  ].join("");
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Receipt #${row.tokenNo}</title><style>
body{font-family:system-ui,sans-serif;color:#0f172a;margin:24px;font-size:13px}h1{font-size:18px;margin:0}.muted{color:#64748b}
table{width:100%;border-collapse:collapse;margin-top:14px}td{padding:6px 0;border-bottom:1px solid #e2e8f0;vertical-align:top}.r{text-align:right;white-space:nowrap}
.sub{color:#64748b;font-size:11px}.total td{font-weight:700;font-size:15px;border-bottom:0}.paid{margin-top:10px;font-weight:600}
</style></head><body>
<h1>${esc(clinic?.name ?? "Lab")}</h1><div class="muted">${esc(clinic?.address ?? "")}${clinic?.phone ? ` · ${esc(clinic.phone)}` : ""}</div>
<p><b>Receipt</b> · #${row.tokenNo} · ${new Date().toLocaleDateString("en-IN")}<br>${esc(row.patientName)}${row.age != null ? `, ${row.age} y` : ""}${row.lab.referredBy ? `<br><span class="muted">Referred by ${esc(row.lab.referredBy.name)}</span>` : ""}</p>
<table>${lines}${extra}<tr class="total"><td>Total</td><td class="r">${money(row.total)}</td></tr></table>
<p class="paid">${row.paymentStatus === "paid" ? `Paid${row.paymentMode ? ` by ${esc(row.paymentMode.toUpperCase())}` : ""}` : `Due: ${money(row.total)}`}</p>
<p class="muted">Thank you. Your report comes on WhatsApp as a private link.</p>
<script>window.onload=()=>window.print()</script></body></html>`);
  win.document.close();
}

export function Kpi({ label, value, tone }: { label: string; value: string; tone?: "good" | "warn" }) {
  return (
    <div className={cn("rounded-2xl border px-3.5 py-3", tone === "warn" ? "border-warning/30 bg-warning/10" : tone === "good" ? "border-success/25 bg-success/[0.07]" : "border-border bg-card")}>
      <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

function VisitCard({ row, bookingUrl, homeAllowed, clinic }: { row: LabVisit; bookingUrl?: string; homeAllowed: boolean; clinic: ReceiptClinic }) {
  const queryClient = useQueryClient();
  const team = useQuery({ ...labTeamQuery, enabled: homeAllowed && row.lab.collection === "home" });
  const [payMode, setPayMode] = useState<"cash" | "upi" | "card">("cash");
  const pay = useMutation({
    mutationFn: () => markLabPaid(row.id, payMode),
    onSuccess: async () => {
      toast.success(`₹${row.total.toLocaleString("en-IN")} marked paid. Receipt goes on WhatsApp when that message is on.`);
      await refresh();
    },
    onError: (error) => toast.error(error),
  });
  const waReceipt = useMutation({
    mutationFn: () => sendReceipt(row.id),
    onSuccess: (result) => toastReceiptResult(result, row.patientName),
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
  const reached = useMutation({
    mutationFn: () => markReached(row.id),
    onSuccess: async () => refresh(),
    onError: (error) => toast.error(error),
  });
  const [editing, setEditing] = useState<"discount" | "referral" | null>(null);
  const [discountAmount, setDiscountAmount] = useState(String(row.lab.discount?.amount ?? ""));
  const [discountReason, setDiscountReason] = useState(row.lab.discount?.reason ?? "");
  const [refName, setRefName] = useState(row.lab.referredBy?.name ?? "");
  const [refPhone, setRefPhone] = useState(row.lab.referredBy?.phone?.replace(/^\+91/, "") ?? "");
  const discount = useMutation({
    mutationFn: () => giveLabDiscount(row.id, Number(discountAmount || 0), discountReason),
    onSuccess: async (result) => {
      toast.success(`Total is now ₹${result.total.toLocaleString("en-IN")}.`);
      setEditing(null);
      await refresh();
    },
    onError: (error) => toast.error(error),
  });
  const referral = useMutation({
    mutationFn: () => setLabReferral(row.id, refName, refPhone.trim() || null),
    onSuccess: async () => {
      toast.success(refName.trim() ? "Referring doctor saved." : "Referring doctor removed.");
      setEditing(null);
      await refresh();
    },
    onError: (error) => toast.error(error),
  });
  const file = useRef<HTMLInputElement>(null);
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: ["lab-visits"] }), queryClient.invalidateQueries({ queryKey: ["lab-field"] })]);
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
            ₹{row.total.toLocaleString("en-IN")} {row.paymentStatus === "paid" ? `paid${row.paymentMode ? ` · ${row.paymentMode.toUpperCase()}` : ""}${row.lab.paidTo && row.paymentMode === "cash" && row.lab.collection === "home" ? ` to ${row.lab.paidTo.name.split(" ")[0]}` : ""}` : "due"}
          </span>
        </div>
      </div>

      <p className="mt-3 text-xs">
        <span className="font-semibold">Tests:</span>{" "}
        {row.lab.tests.map((test, index) => (
          <span key={test.id}>
            {index ? ", " : ""}
            {test.name}
            {test.includes?.length ? <span className="text-muted-foreground"> ({test.includes.join(", ")})</span> : null}
          </span>
        ))}
        {row.lab.fastingHours > 0 ? <span className="ml-2 rounded-full bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-700">Fasting {row.lab.fastingHours} h</span> : null}
      </p>
      {row.lab.homeCharge || row.lab.discount ? (
        <p className="mt-1 text-[11px] text-muted-foreground">
          Tests ₹{row.lab.subtotal.toLocaleString("en-IN")}
          {row.lab.homeCharge ? ` + home collection ₹${row.lab.homeCharge.toLocaleString("en-IN")}` : ""}
          {row.lab.discount ? ` − discount ₹${row.lab.discount.amount.toLocaleString("en-IN")} (${row.lab.discount.reason}, by ${row.lab.discount.by})` : ""}
        </p>
      ) : null}
      {row.lab.referredBy ? (
        <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Stethoscope className="size-3.5 text-primary" /> Referred by <span className="font-semibold text-foreground">{row.lab.referredBy.name}</span>
          {row.lab.referredBy.phone ? ` · ${row.lab.referredBy.phone}` : ""}
        </p>
      ) : null}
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
                {person.role === "collector" ? " · Collector" : person.role === "owner" ? " · Owner" : " · Reception"}
              </option>
            ))}
          </Select>
          {row.lab.assignedTo ? (
            row.lab.reachedAt ? (
              <span className="text-xs font-semibold text-amber-700">At the patient&apos;s home · {clock(row.lab.reachedAt)}</span>
            ) : row.lab.onTheWayAt ? (
              <span className="flex items-center gap-2 text-xs font-semibold text-primary">
                On the way · patient told
                <Button size="xs" variant="outline" loading={reached.isPending} onClick={() => reached.mutate()}>
                  Reached
                </Button>
              </span>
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

      {editing === "discount" ? (
        <form
          className="mt-2 flex flex-wrap items-end gap-2 rounded-xl bg-muted/30 px-3 py-2"
          onSubmit={(event) => {
            event.preventDefault();
            discount.mutate();
          }}
        >
          <label className="label w-24 text-xs">
            Discount ₹
            <input className="field" inputMode="numeric" value={discountAmount} onChange={(event) => setDiscountAmount(event.target.value.replace(/\D/g, ""))} placeholder="50" />
          </label>
          <label className="label min-w-40 flex-1 text-xs">
            Why
            <input className="field" value={discountReason} onChange={(event) => setDiscountReason(event.target.value)} placeholder="Senior citizen" maxLength={80} />
          </label>
          <Button size="sm" type="submit" loading={discount.isPending}>
            Save
          </Button>
          <Button size="sm" type="button" variant="ghost" onClick={() => setEditing(null)}>
            Cancel
          </Button>
        </form>
      ) : null}
      {editing === "referral" ? (
        <form
          className="mt-2 flex flex-wrap items-end gap-2 rounded-xl bg-muted/30 px-3 py-2"
          onSubmit={(event) => {
            event.preventDefault();
            referral.mutate();
          }}
        >
          <label className="label min-w-40 flex-1 text-xs">
            Referring doctor
            <input className="field" value={refName} onChange={(event) => setRefName(event.target.value)} placeholder="Dr. Mehta" maxLength={80} />
          </label>
          <label className="label w-36 text-xs">
            Mobile (optional)
            <input className="field" inputMode="numeric" value={refPhone} onChange={(event) => setRefPhone(event.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="98765 43210" />
          </label>
          <Button size="sm" type="submit" loading={referral.isPending}>
            Save
          </Button>
          <Button size="sm" type="button" variant="ghost" onClick={() => setEditing(null)}>
            Cancel
          </Button>
        </form>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-1">
        {row.paymentStatus !== "paid" ? (
          <Button size="xs" variant="ghost" onClick={() => setEditing(editing === "discount" ? null : "discount")}>
            <Percent /> {row.lab.discount ? "Change discount" : "Discount"}
          </Button>
        ) : null}
        <Button size="xs" variant="ghost" onClick={() => setEditing(editing === "referral" ? null : "referral")}>
          <Stethoscope /> {row.lab.referredBy ? "Change referring doctor" : "Referring doctor"}
        </Button>
        <Button size="xs" variant="ghost" onClick={() => printReceipt(row, clinic)}>
          <Printer /> Slip
        </Button>
        {row.paymentStatus === "paid" || row.paymentStatus === "free" ? (
          <>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => {
                void downloadInvoicePdf(row.id).catch((err) =>
                  toast.error(err instanceof ApiError ? err.message : "Could not open receipt"),
                );
              }}
            >
              <FileText /> {clinic?.gstin ? "GST invoice" : "Receipt PDF"}
            </Button>
            <Button
              size="xs"
              variant="ghost"
              disabled={waReceipt.isPending}
              onClick={() => waReceipt.mutate()}
            >
              <MessageCircle /> {waReceipt.isPending ? "Sending…" : "WhatsApp receipt"}
            </Button>
          </>
        ) : null}
      </div>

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
