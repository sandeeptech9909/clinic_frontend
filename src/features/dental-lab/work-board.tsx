"use client";

import { apiRequest } from "@/api/client";
import { challanPdf, openCaseFile, clientStatementPdf } from "@/api/dental-lab/dental-lab.api";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactNode } from "react";
import { z } from "zod";
import Link from "next/link";
import { ChevronRight, Clock3, PackageCheck, Truck, Users, Wallet, ClipboardCheck } from "lucide-react";
import { inr } from "./case-parts";

const str = z.string(),
  opt = str.nullish();
const job = z.object({
  files: z.array(z.object({ id: str, fileName: str })),
  id: str,
  order: str,
  patient: str,
  version: str,
  canReprice: z.boolean().optional(),
  rate: z.number().nullish(),
  work: str,
  details: str,
  clinic: str,
  phone: opt,
  address: opt,
  due: opt,
  delivered: opt,
  urgent: z.boolean(),
  status: str,
  stage: str,
  transitions: z.array(str),
  remake: opt,
  original: opt,
  fault: opt,
  workflow: z
    .object({
      source: opt,
      technician: opt,
      driver: opt,
      materials: opt,
      instructions: opt,
      reason: opt,
      paused: z.boolean().optional(),
      time: opt,
      retry: opt,
      claim: opt,
      approvedBy: opt,
      approved: opt,
      trial: opt,
      cost: z.number().optional(),
    })
    .nullish(),
  history: z.array(z.object({ at: str, by: str, status: str, note: opt })),
  trips: z.array(z.object({ id: str, no: z.number() })),
});
const board = z.object({
  role: str,
  today: str,
  minutes: z.number(),
  jobs: z.array(job),
  people: z.array(z.object({ id: str, name: str, role: str })),
  customers: z.array(z.object({ id: str, name: str, advance: z.number(), limit: z.number(), due: z.number() })),
  bills: z.array(
    z.object({
      id: str,
      no: str,
      clientId: str,
      due: opt,
      paid: z.number(),
      balance: z.number(),
      channel: opt,
      receipts: z.array(z.object({ id: str, amount: z.number(), date: str, mode: str, ref: opt, originalId: opt })),
    }),
  ),
  entries: z.array(
    z.object({ _id: str, date: str, clientId: str, by: str, kind: str, note: str, amount: z.number(), invoice: opt }),
  ),
});
type Board = z.infer<typeof board>;
type Job = z.infer<typeof job>;
type Save = (data: Record<string, unknown>, url?: string) => Promise<boolean>;
const select = "min-h-10 w-full min-w-0 rounded-lg border border-border bg-card px-2 text-sm";
const labels: Record<string, string> = {
  pickup: "Pickup pending",
  intake: "Intake",
  verified: "Verified",
  design: "Design / CAD",
  production: "Production",
  trial_ready: "Ready for trial",
  trial_out: "Sent for trial",
  trial_return: "Trial returned",
  correction: "Correction",
  finish: "Finishing",
  qc: "Quality check",
  ready: "Ready to dispatch",
  dispatched: "In transit",
  delivered: "Delivered",
  placed: "Awaiting acceptance",
  paused: "On hold",
  manager: "Lab manager",
  owner: "Owner",
  reception: "Reception",
  technician: "Technician",
  delivery: "Delivery",
  accounts: "Accounts",
};
const status = (j: Job) =>
  j.status === "dispatched" || j.status === "delivered"
    ? j.status
    : j.workflow?.paused
      ? "paused"
      : j.stage === "pickup"
        ? "pickup"
        : j.status === "placed"
          ? "placed"
          : j.stage;
const inputNote = "Feedback, exception or handover note";
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 content-start gap-1 text-xs font-medium text-muted-foreground">
      {label}
      {children}
    </label>
  );
}
function Tabs({ items, value, set }: { items: string[]; value: string; set: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
      {items.map((t) => (
        <button
          type="button"
          key={t}
          onClick={() => set(t)}
          aria-pressed={value === t}
          className="min-h-9 grow rounded-md px-2 text-xs font-semibold text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-xs"
        >
          {t}
        </button>
      ))}
    </div>
  );
}

export function WorkBoard() {
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["dental-lab", "work"],
    queryFn: () => apiRequest({ url: "/dental-lab/work" }, board),
    refetchInterval: 30000,
  });
  const [selected, pick] = useState(() =>
      typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("item") || "",
    ),
    [search, setSearch] = useState(""),
    [tab, setTab] = useState(() =>
      typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("view") || "",
    ),
    [filter, setFilter] = useState(() =>
      typeof window === "undefined" ? "Open" : new URLSearchParams(window.location.search).get("filter") || "Open",
    ),
    [message, tell] = useState("");
  const [pending, busy] = useState(false);
  const lock = useRef(false);
  const data = query.data;
  const save: Save = async (body, url = "/dental-lab/work") => {
    if (lock.current) return false;
    lock.current = true;
    busy(true);
    tell("");
    try {
      await apiRequest({ url, method: "POST", data: body }, z.unknown());
      // The board itself first; the dashboard, cases and invoices refresh behind it.
      const board = cache.invalidateQueries({ queryKey: ["dental-lab", "work"] });
      void cache.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === "dental-lab" && queryKey[1] !== "work" });
      await board;
      tell("Saved");
      return true;
    } catch (e) {
      tell(e instanceof Error ? e.message : "Could not save");
      void query.refetch();
      return false;
    } finally {
      lock.current = false;
      busy(false);
    }
  };
  if (!data)
    return (
      <Page>
        <Panel>{query.error?.message ?? "Loading work…"}</Panel>
      </Page>
    );
  const { today, role, people, bills } = data;
  const mgr = ["owner", "manager"].includes(role),
    finance = ["owner", "accounts"].includes(role);
  const solo = soloOwner(data);
  const tabs = [
    ...(role === "accounts" ? [] : ["Work"]),
    ...(mgr && !solo ? ["Workload"] : []),
    ...(role === "owner" && !solo ? ["Roles"] : []),
    ...(finance ? ["Accounts"] : []),
  ];
  const view = tabs.includes(tab) ? tab : tabs[0]!;
  const open = data.jobs.filter((j) => j.status !== "delivered");
  const date = (j: Job) =>
    j.status === "delivered" ? j.delivered?.slice(0, 10) || "9999" : j.workflow?.retry || j.due || "9999";
  const overdue = (j: Job) => {
    if (j.status === "delivered") return false;
    const [hours, minutes] = (j.workflow?.time || "24:00").split(":").map(Number);
    return date(j) < today || (date(j) === today && hours * 60 + minutes < data.minutes);
  };
  const jobs = (filter === "Done" ? data.jobs.filter((j) => j.status === "delivered") : open)
    .filter((j) => {
      const s = status(j);
      return (
        (filter === "Open" ||
          filter === "Done" ||
          (filter === "Late" && overdue(j)) ||
          (filter === "Due today" && date(j) === today) ||
          (filter === "Pickup" && s === "pickup") ||
          (filter === "Trial" && s.startsWith("trial")) ||
          (filter === "Trips" && ["ready", "pickup", "dispatched"].includes(s)) ||
          (filter === "QC" && s === "qc") ||
          (filter === "Held" && s === "paused") ||
          (filter === "Urgent" && j.urgent) ||
          (filter === "Unassigned" && !j.workflow?.technician)) &&
        [j.order, j.work, j.clinic, j.patient, j.details, people.find((p) => p.id === j.workflow?.technician)?.name]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase().trim())
      );
    })
    .sort(
      (a, b) =>
        Number(b.urgent) - Number(a.urgent) ||
        date(a).localeCompare(date(b)) ||
        (a.workflow?.time || "24").localeCompare(b.workflow?.time || "24"),
    );
  const current = jobs.find((j) => j.id === selected) ?? jobs[0];
  const due = bills.filter((i) => i.due && i.due <= today).reduce((sum, i) => sum + i.balance, 0);
  return (
    <Page>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">
            {role === "accounts"
              ? "Clinic accounts"
              : role === "delivery"
                ? "My trips"
                : role === "technician"
                  ? "My bench"
                  : "Production board"}
          </h1>
          <p className="text-xs text-muted-foreground">
            {solo ? "Solo lab" : labels[role]} · {today}
          </p>
        </div>
        <Tabs
          items={tabs}
          value={view}
          set={(v) => {
            setTab(v);
            tell("");
          }}
        />
      </header>
      {message && (
        <button
          type="button"
          aria-live="polite"
          onClick={() => tell("")}
          className={
            "sticky top-0 z-20 rounded-lg border bg-card p-2 text-left text-sm " +
            (message === "Saved" ? "text-primary" : "text-destructive")
          }
        >
          {message} ×
        </button>
      )}
      <fieldset disabled={pending} className="grid min-w-0 gap-2.5">
        {view === "Work" && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "Due today", n: open.filter((j) => date(j) === today).length, Icon: Clock3 },
                { label: "Late", n: open.filter(overdue).length, Icon: Clock3 },
                { label: "QC", n: open.filter((j) => status(j) === "qc").length, Icon: ClipboardCheck },
                {
                  label: "Trips",
                  n: open.filter((j) => ["ready", "pickup", "dispatched"].includes(status(j))).length,
                  Icon: Truck,
                },
              ].map(({ label, n, Icon }) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={filter === label}
                  onClick={() => setFilter(label)}
                  className="rounded-lg border border-border bg-card p-3 text-left aria-pressed:border-primary"
                >
                  <Icon className="float-right size-4 text-primary" />
                  <span className="text-xs">{label}</span>
                  <b className="block text-xl">{n}</b>
                </button>
              ))}
            </div>
            <div className="grid min-w-0 gap-2.5 xl:grid-cols-[minmax(18rem,2fr)_minmax(0,3fr)]">
              <Panel className="min-w-0 self-start">
                <div className="flex flex-wrap gap-2">
                  <Input
                    aria-label="Search work"
                    placeholder="Order, clinic, technician…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="min-w-36 flex-1"
                  />
                  <select
                    aria-label="Work filter"
                    className={select + " max-w-36"}
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    {["Open", "Due today", "Late", "Urgent", ...(solo ? [] : ["Unassigned"]), "Held", "Pickup", "Trial", "QC", "Trips", "Done"].map(
                      (t) => (
                        <option key={t}>{t}</option>
                      ),
                    )}
                  </select>
                </div>
                <p className="my-2 text-xs text-muted-foreground">
                  {jobs.length} {jobs.length === 1 ? "item" : "items"} · Urgent first, then deadline
                </p>
                <div className="max-h-[36dvh] divide-y divide-border overflow-auto rounded-lg border border-border xl:max-h-[60dvh]">
                  {jobs.map((j) => (
                    <button
                      type="button"
                      key={j.id}
                      onClick={() => {
                        pick(j.id);
                        tell("");
                      }}
                      aria-pressed={j === current}
                      className="block w-full p-3 text-left text-sm wrap-anywhere aria-pressed:bg-primary/5"
                    >
                      <ChevronRight className="float-right size-4" />
                      <b>{j.order}</b> · {j.work}
                      {j.urgent && <strong className="ml-1 text-xs text-destructive">Urgent</strong>}
                      <span className="block text-xs">
                        {j.clinic}
                        {j.patient ? " · " + j.patient : ""}
                      </span>
                      <span className="mt-1 flex flex-wrap justify-between gap-1 text-xs">
                        <span className="font-semibold text-primary">{labels[status(j)]}</span>
                        <span className={overdue(j) ? "text-destructive" : ""}>
                          {date(j) === "9999" ? "No deadline" : date(j)} {j.workflow?.time}
                        </span>
                      </span>
                    </button>
                  ))}
                  {!jobs.length && <p className="p-6 text-sm">No work matches this view.</p>}
                </div>
              </Panel>
              {current && <JobPane key={current.id + current.version} row={current} data={data} save={save} />}
            </div>
          </>
        )}
        {view === "Roles" && (
          <Panel>
            <h2 className="font-semibold">Staff access</h2>
            <p className="my-2 text-sm">
              Add a login in{" "}
              <Link href="/dental-lab/team" className="text-primary underline">
                Team
              </Link>
              . Technicians and delivery staff see their own assigned items.
            </p>
            {people.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-3 text-sm">
                <b>{p.name}</b>
                {p.role === "owner" ? (
                  "Owner"
                ) : (
                  <select
                    className={select + " max-w-48"}
                    aria-label={"Role for " + p.name}
                    value={p.role}
                    onChange={(e) => {
                      if (confirm("Change access for " + p.name + " to " + labels[e.target.value] + "?"))
                        void save({ action: "assign", id: p.id, role: e.target.value });
                    }}
                  >
                    {["manager", "reception", "technician", "delivery", "accounts"].map((k) => (
                      <option key={k} value={k}>
                        {labels[k]}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </Panel>
        )}
        {view === "Workload" && (
          <Panel>
            <h2 className="flex items-center gap-2 font-semibold">
              <Users className="size-4" /> Team workload
            </h2>
            <p className="my-2 text-xs">
              All orders · {open.filter((j) => !j.workflow?.technician).length} unassigned ·{" "}
              {data.jobs.filter((j) => j.remake).length} remakes
            </p>
            {people.map((p) => {
              const assigned = data.jobs.filter((j) => [j.workflow?.technician, j.workflow?.driver].includes(p.id));
              return (
                <div key={p.id} className="grid gap-1 border-t py-3 text-sm sm:grid-cols-3">
                  <b>
                    {p.name} · {labels[p.role]}
                  </b>
                  <span>
                    {assigned.filter((j) => j.status !== "delivered").length} active ·{" "}
                    {assigned.filter((j) => j.status === "delivered").length} delivered
                  </span>
                  <span>
                    {assigned.filter((j) => j.remake).length} remakes ·{" "}
                    {inr(assigned.reduce((n, j) => n + (j.workflow?.cost ?? 0), 0))} cost
                  </span>
                </div>
              );
            })}
            <h3 className="mt-3 font-semibold">Remakes and claims</h3>
            <div className="my-2 flex flex-wrap gap-2">
              {["lab", "clinic", "other"].map((fault) => (
                <span key={fault} className="rounded-lg bg-muted px-3 py-1 text-xs capitalize">
                  {fault} · {data.jobs.filter((j) => j.fault === fault).length}
                </span>
              ))}
            </div>
            {data.jobs
              .filter((j) => j.remake)
              .map((j) => (
                <p key={j.id} className="border-t py-2 text-sm">
                  {j.order} · {j.original} · {j.remake} · {j.fault} · {j.workflow?.claim ?? "Review pending"} ·{" "}
                  {inr(j.workflow?.cost ?? 0)}
                </p>
              ))}
          </Panel>
        )}
        {view === "Accounts" && (
          <>
            <Panel>
              <h2 className="flex items-center gap-2 font-semibold">
                <Wallet className="size-4" /> Collections due through today · {inr(due)}
              </h2>
            </Panel>
            <Books data={data} save={save} />
          </>
        )}
      </fieldset>
    </Page>
  );
}

function soloOwner(data: Board) {
  return data.role === "owner" && data.people.length === 1 && data.people[0]?.role === "owner" ? data.people[0] : undefined;
}

function JobPane({ row: j, data, save }: { row: Job; data: Board; save: Save }) {
  const solo = soloOwner(data);
  const w = j.workflow,
    { role, people } = data;
  const office = ["owner", "manager", "reception"].includes(role),
    manager = ["owner", "manager"].includes(role);
  const [note, setNote] = useState(""),
    [retry, date] = useState(data.today),
    [receiver, setReceiver] = useState(""),
    [cost, setCost] = useState(""),
    [proof, file] = useState<File | null>(null);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null),
    signed = useRef(false);
  const act = (action: string, extra: Record<string, unknown> = {}) =>
    save({ id: j.id, action, note, version: j.version, ...extra });
  const assigned = (key: "driver" | "technician", title: string) => (
    <Field label={title}>
      <select name={key} className={select} defaultValue={w?.[key] || ""}>
        <option value="">Not assigned</option>
        {people
          .filter((p) => [key === "driver" ? "delivery" : "technician", "manager", "owner"].includes(p.role))
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
      </select>
    </Field>
  );
  async function deliver() {
    try {
      let attachment;
      if (proof) {
        if (proof.size > 8 * 1024 * 1024) throw Error("Photo must be under 8 MB.");
        const url = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result));
          r.onerror = () => reject(Error("Photo could not be read"));
          r.readAsDataURL(proof);
        });
        attachment = { fileName: "delivery-" + proof.name, data: url };
      } else if (signed.current) attachment = { fileName: "signature-" + j.order + ".png", data: canvas.current?.toDataURL() };
      await save({ id: j.id, receivedBy: receiver, proof: attachment }, "/dental-lab/handover");
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <Panel className="min-w-0 space-y-3 text-sm wrap-anywhere">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">
            {j.order} · {j.work}
          </h2>
          <p>
            {j.patient} · {j.clinic}
          </p>
          <p className="text-xs text-muted-foreground">{j.details}</p>
        </div>
        <b className="rounded-md bg-primary/10 px-2 py-1 text-xs text-primary">{labels[status(j)]}</b>
      </div>
      {office && (
        <div className="flex flex-wrap gap-3 text-primary">
          <Link href={"/dental-lab/cases/" + j.id}>Open order ↗</Link>
          {manager && j.stage === "ready" && <Link href="/dental-lab/deliveries">Dispatch ↗</Link>}
          {j.trips.map((t) => (
            <button key={t.id} type="button" onClick={() => void challanPdf(t.id, false)}>
              Challan #{t.no}
            </button>
          ))}
        </div>
      )}
      {role === "delivery" && (
        <p>
          {j.address} · <a href={"tel:" + j.phone}>{j.phone}</a>
        </p>
      )}
      {j.files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {j.files.map((item) => (
            <Button
              key={item.id}
              variant="outline"
              onClick={() => void openCaseFile(j.id, item.id).catch(() => setError("File unavailable"))}
            >
              {item.fileName}
            </Button>
          ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {w && (
        <p className="rounded-lg bg-muted p-2">
          {[w.source, w.materials, w.instructions, w.trial, w.approved, w.reason, w.retry && "Retry " + w.retry]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      {j.status !== "delivered" && (
        <>
          {office && (
            <details open={!w}>
              <summary className="cursor-pointer font-semibold">{solo ? "Intake & deadline" : "Intake & assignments"}</summary>
              <form
                className="mt-2 grid gap-2 sm:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void act("configure", Object.fromEntries(new FormData(e.currentTarget)));
                }}
              >
                <Field label="Intake type">
                  <select name="source" className={select} defaultValue={w?.source || "Impression"}>
                    <option>Impression</option>
                    <option>Scan</option>
                    <option>Both</option>
                  </select>
                </Field>
                <Field label="Delivery deadline">
                  <Input type="date" name="date" defaultValue={j.due || ""} />
                </Field>
                <Field label="Needed by · local time">
                  <Input name="time" type="time" defaultValue={w?.time || ""} />
                </Field>
                {solo ? (
                  <div className="sm:col-span-2 rounded-lg bg-muted p-3 text-sm">
                    <strong>Handling this yourself</strong>
                    <p>You manage production, QC and delivery. No staff login needed.</p>
                    <input type="hidden" name="technician" value={solo.id} />
                    <input type="hidden" name="driver" value={solo.id} />
                  </div>
                ) : (
                  <>
                    {assigned("technician", "Technician")}
                    {assigned("driver", "Delivery person")}
                  </>
                )}
                <Field label="Received materials / missing items">
                  <Input
                    name="materials"
                    maxLength={300}
                    placeholder="Model, bite, shade photo…"
                    defaultValue={w?.materials || ""}
                  />
                </Field>
                <Field label="Item instructions">
                  <Input name="instructions" maxLength={300} defaultValue={w?.instructions || ""} />
                </Field>
                {j.stage === "intake" && (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" name="stage" value="pickup" /> Request pickup
                  </label>
                )}
                <Button type="submit">{solo ? "Save intake" : "Save assignments"}</Button>
              </form>
            </details>
          )}
          {j.canReprice && (
            <details>
              <summary className="cursor-pointer font-semibold">
                Agreed unit price · {j.rate != null ? inr(j.rate) : "Price list"}
              </summary>
              <form
                className="mt-2 grid gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fields = new FormData(e.currentTarget);
                  void act("reprice", { amount: Number(fields.get("amount")), note: fields.get("reason") });
                }}
              >
                <Field label="Revised price ₹">
                  <Input name="amount" type="number" min="0" step="0.01" required defaultValue={j.rate ?? ""} />
                </Field>
                <Field label="Reason for changing the agreed price">
                  <Input name="reason" required maxLength={200} />
                </Field>
                <Button type="submit" variant="outline">
                  Update agreed price
                </Button>
              </form>
            </details>
          )}
          <Field label={inputNote}>
            <Input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {j.remake && manager && (
            <div className="grid gap-2 rounded-lg border p-3">
              <b>Remake · {j.remake}</b>
              <span>{w?.claim ?? "Review required"}</span>
              <Input
                aria-label="Remake cost"
                type="number"
                placeholder="Lab cost ₹"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
              />
              <Button disabled={!note.trim()} onClick={() => act("claim", { amount: Number(cost) })}>
                Approve claim and cost
              </Button>
            </div>
          )}
          {j.status !== "dispatched" && (
            <div className="flex flex-wrap gap-2">
              {!w?.paused &&
                j.transitions.map((stage) => (
                  <Button
                    key={stage}
                    disabled={!w || (j.status === "placed" && stage !== "intake")}
                    onClick={() => act("stage", { stage })}
                  >
                    {stage === "ready"
                      ? "Approve QC"
                      : stage === "trial_return"
                        ? "Record trial feedback"
                        : stage === "intake"
                          ? "Confirm pickup"
                          : labels[stage]}
                  </Button>
                ))}
              {w && (manager || role === "technician") && (
                <Button variant="outline" onClick={() => act(w.paused ? "resume" : "pause")}>
                  {w.paused ? "Resume" : "Pause"}
                </Button>
              )}
            </div>
          )}
          {j.status === "placed" && <p className="text-xs">Reception must accept this order before verification.</p>}
          {(manager || role === "delivery") && ["pickup", "dispatched"].includes(status(j)) && (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Failed trip · retry on">
                <Input type="date" min={data.today} value={retry} onChange={(e) => date(e.target.value)} />
              </Field>
              <Button variant="outline" disabled={!note.trim()} onClick={() => act("failed", { date: retry })}>
                Reschedule trip
              </Button>
            </div>
          )}
          {j.status === "dispatched" && (manager || role === "delivery") && (
            <div className="grid min-w-0 gap-2">
              <Field label="Received by">
                <Input maxLength={60} value={receiver} onChange={(e) => setReceiver(e.target.value)} />
              </Field>
              <Field label="Proof photo or signature">
                <input
                  type="file"
                  className="w-full"
                  accept="image/jpeg,image/png"
                  onChange={(e) => file(e.target.files?.[0] ?? null)}
                />
              </Field>
              {!proof && (
                <>
                  <canvas
                    aria-label="Receiver signature"
                    ref={canvas}
                    width={640}
                    height={160}
                    className="w-full touch-none rounded-lg border bg-white"
                    onPointerDown={(e) => {
                      const c = e.currentTarget;
                      c.setPointerCapture(e.pointerId);
                      const ctx = c.getContext("2d")!;
                      ctx.beginPath();
                      ctx.moveTo(
                        (e.nativeEvent.offsetX * c.width) / c.clientWidth,
                        (e.nativeEvent.offsetY * c.height) / c.clientHeight,
                      );
                    }}
                    onPointerMove={(e) => {
                      const c = e.currentTarget;
                      if (!c.hasPointerCapture(e.pointerId)) return;
                      const ctx = c.getContext("2d")!;
                      ctx.lineWidth = 3;
                      ctx.lineTo(
                        (e.nativeEvent.offsetX * c.width) / c.clientWidth,
                        (e.nativeEvent.offsetY * c.height) / c.clientHeight,
                      );
                      ctx.stroke();
                      signed.current = true;
                    }}
                  />
                  <button
                    onClick={() => {
                      canvas.current?.getContext("2d")?.clearRect(0, 0, 640, 160);
                      signed.current = false;
                    }}
                  >
                    Clear signature
                  </button>
                </>
              )}
              <Button disabled={!receiver.trim()} onClick={deliver}>
                <PackageCheck />
                Confirm handover
              </Button>
            </div>
          )}
        </>
      )}
      <details>
        <summary>Recent activity</summary>
        {j.history
          .slice()
          .reverse()
          .map((h, i) => (
            <p key={i} className="border-b py-2 text-xs">
              {new Date(h.at).toLocaleString()} · {h.by} · {h.note || h.status}
            </p>
          ))}
      </details>
    </Panel>
  );
}

const actions: Record<string, string> = {
  advance: "Receive advance",
  apply: "Apply advance to invoice",
  withdraw: "Return unused advance",
  limit: "Set credit limit",
  opening: "Enter opening dues",
  credit: "Issue credit note",
  refund: "Record refund",
  reversal: "Reverse receipt",
};
function Books({ data, save }: { data: Board; save: Save }) {
  const [client, choose] = useState(data.customers[0]?.id || ""),
    [action, set] = useState("advance"),
    [invoice, setInvoice] = useState(""),
    [receipt, setReceipt] = useState(""),
    [amount, value] = useState(""),
    [note, reason] = useState("");
  const idempotency = useRef("");
  const customer = data.customers.find((c) => c.id === client);
  const standalone = ["advance", "withdraw", "limit", "opening"].includes(action);
  const bills = data.bills.filter((b) => b.clientId === client);
  const bill = bills.find((b) => b.id === invoice);
  const returning = ["refund", "reversal"].includes(action);
  if (!customer) return <Panel>Add a clinic before recording transactions.</Panel>;
  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-2">
      <Panel className="min-w-0 space-y-3">
        <Field label="Clinic account">
          <select
            className={select}
            value={client}
            onChange={(e) => {
              choose(e.target.value);
              setInvoice("");
              setReceipt("");
              value("");
              reason("");
            }}
          >
            {data.customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <dl className="grid grid-cols-3 gap-2 rounded-lg bg-muted p-3 text-xs">
          <div>
            <dt>Unpaid</dt>
            <dd className="font-semibold">{inr(customer.due)}</dd>
          </div>
          <div>
            <dt>Advance</dt>
            <dd className="font-semibold">{inr(customer.advance)}</dd>
          </div>
          <div>
            <dt>Credit limit</dt>
            <dd className="font-semibold">{customer.limit ? inr(customer.limit) : "Off"}</dd>
          </div>
        </dl>
        <form
          className="grid gap-3"
          onChange={() => {
            idempotency.current = "";
          }}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!confirm(actions[action] + " · " + customer.name + " · " + inr(Number(amount)) + "?")) return;
            const ok = await save({
              action,
              id: standalone ? client : invoice,
              amount: Number(amount),
              note,
              key: (idempotency.current ||= crypto.randomUUID()),
              receipt: returning ? receipt : undefined,
            });
            if (ok) {
              reason("");
              value("");
              setReceipt("");
              idempotency.current = "";
            }
          }}
        >
          <Field label="Account action">
            <select
              className={select}
              value={action}
              onChange={(e) => {
                set(e.target.value);
                setReceipt("");
                value("");
              }}
            >
              {Object.entries(actions).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          {!standalone && (
            <Field label="Issued invoice">
              <select
                aria-label="Issued invoice"
                required
                className={select}
                value={invoice}
                onChange={(e) => {
                  setInvoice(e.target.value);
                  setReceipt("");
                }}
              >
                <option value="">Select invoice</option>
                {bills.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.no} · Due {inr(b.balance)} · Settled {inr(b.paid)}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {returning && (
            <Field label="Original receipt">
              <select required className={select} value={receipt} onChange={(e) => setReceipt(e.target.value)}>
                <option value="">Select receipt</option>
                {bill?.receipts
                  .filter((r) => r.amount > 0)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.date} · {r.mode} · {inr(r.amount)} · {r.ref}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          <Field label="Amount ₹">
            <Input
              required
              type="number"
              min={action === "limit" ? 0 : 0.01}
              step="0.01"
              value={amount}
              onChange={(e) => value(e.target.value)}
            />
          </Field>
          <Field label="Reason or transaction reference">
            <Input required maxLength={300} value={note} onChange={(e) => reason(e.target.value)} />
          </Field>
          <p className="text-xs text-muted-foreground">
            Records entries only. Complete any transfer separately. Opening dues create an issued balance without sending a
            message.
          </p>
          <Button type="submit">{actions[action]}</Button>
        </form>
      </Panel>
      <Panel className="min-w-0">
        <h2 className="text-sm font-semibold">Issued invoices</h2>
        <div className="mt-1 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void clientStatementPdf(client, data.today.slice(0, 7) + "-01", data.today)}>
            Clinic statement
          </Button>
          <Link href="/dental-lab/invoices" className="self-center text-primary">
            Invoices ↗
          </Link>
        </div>
        {bills.map((b) => (
          <Link
            key={b.id}
            href={"/dental-lab/invoices/" + b.id}
            className="flex flex-wrap justify-between gap-1 border-b py-3 text-sm"
          >
            <span>
              {b.no} · {b.channel === "whatsapp" ? "WhatsApp queued" : b.channel === "email" ? "Email" : "Issued"}
            </span>
            <b>{inr(b.balance)} due</b>
          </Link>
        ))}
        <h2 className="mt-4 text-sm font-semibold">Recent adjustments</h2>
        {data.entries
          .filter((e) => e.clientId === client)
          .map((e) => (
            <div key={e._id} className="border-b py-2 text-xs wrap-anywhere">
              <b>
                {actions[e.kind]} · {inr(e.amount)}
              </b>{" "}
              {e.invoice}
              <p>
                {e.note} · {e.by} · {e.date}
              </p>
            </div>
          ))}
      </Panel>
    </div>
  );
}
