"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { opsApi, pharmacyQuery, type StockItem, type StockItemInput } from "@/api/care/care.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Input, labelClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented, StatCard } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { Card } from "@/features/dashboard/clinic-overview";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, IndianRupee, Minus, Package, PackagePlus, Pill, Plus, Search } from "lucide-react";
import { useState } from "react";

const rupees = (value: number) => `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const errorText = (error: unknown) => (error instanceof ApiError ? error.message : "Could not save. Try again.");
const expiryLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });

type Direction = "add" | "remove";
type RemoveReason = "sale" | "expired" | "damaged";

/**
 * The clinic's own medicine counter. Every medicine shows how much is left against its reorder
 * level, with plain Add and Remove: stock in from a supplier, stock out as a sale, expiry or loss.
 */
export function PharmacyScreen() {
  const session = useQuery(sessionQuery);
  const canEdit = session.data?.role === "owner" || session.data?.role === "receptionist" || session.data?.soloDesk === true;
  const data = useQuery(pharmacyQuery);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "expiring">("all");
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState<{ item: StockItem; direction: Direction } | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["pharmacy"] });

  // One tap: one unit in or out, for the quick counter work.
  const quick = useMutation({
    mutationFn: (input: { item: StockItem; direction: Direction }) => opsApi.move(input.item.id, { qty: 1, reason: input.direction === "add" ? "purchase" : "sale" }),
    onSuccess: refresh,
    onError: (error) => toast.error(errorText(error)),
  });

  const items = (data.data?.items ?? []).filter(
    (item) => item.name.toLowerCase().includes(search.trim().toLowerCase()) && (filter === "all" || (filter === "low" ? item.low : item.expiring)),
  );
  const low = (data.data?.items ?? []).filter((item) => item.low);

  return (
    <Page>
      <h1 className="sr-only">Pharmacy stock</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Package} label="Medicines" value={data.data?.summary.items} loading={data.isPending} hint={data.data ? `Stock worth ${rupees(data.data.summary.stockValue)}` : undefined} />
        <StatCard icon={AlertTriangle} tone={data.data?.summary.low ? "bad" : "default"} label="Low stock" value={data.data?.summary.low} loading={data.isPending} hint="At or below reorder level" />
        <StatCard icon={AlertTriangle} tone="warn" label="Expiring in 60 days" value={data.data?.summary.expiring} loading={data.isPending} hint="Sell first or return" />
        <StatCard icon={IndianRupee} tone="good" label="Sales, 30 days" value={data.data ? rupees(data.data.summary.salesThisMonth) : undefined} loading={data.isPending} hint={data.data ? `${rupees(data.data.summary.salesRecent)} today and yesterday` : undefined} />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="p-0 sm:p-0">
          <div className="flex flex-col gap-3 px-5 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[17px] font-semibold tracking-[-0.02em]">Medicine stock</h2>
              <p className="mt-0.5 text-[13px] text-muted-foreground">Add when a supplier delivers; remove when you sell or throw out</p>
            </div>
            {canEdit ? (
              <Button type="button" className="h-10 gap-1.5 rounded-xl" onClick={() => setAdding(true)}>
                <PackagePlus className="size-4" />
                New medicine
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
            <label className="flex h-10 min-w-48 flex-1 items-center gap-2 rounded-xl bg-muted px-3">
              <Search className="size-4 text-muted-foreground" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search medicine" aria-label="Search medicine" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70" />
            </label>
            <Segmented
              label="Filter"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All" },
                { value: "low", label: "Low", count: data.data?.summary.low },
                { value: "expiring", label: "Expiring", count: data.data?.summary.expiring },
              ]}
            />
          </div>

          <div className="mt-3 hidden grid-cols-[minmax(0,1fr)_9rem_13rem] gap-4 border-y border-border/60 bg-muted/30 px-5 py-2 text-[12px] font-medium text-muted-foreground md:grid">
            <span>Medicine</span>
            <span>In stock</span>
            <span className="text-right">{canEdit ? "Stock in / out" : ""}</span>
          </div>

          {data.isPending ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-14 rounded-xl" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-14 text-center">
              <span className="grid size-14 place-items-center rounded-3xl bg-muted text-muted-foreground">
                <Pill className="size-6" />
              </span>
              <p className="mt-3 text-sm font-semibold">{data.data?.items.length ? "Nothing matches" : "No medicines yet"}</p>
              <p className="mt-1 max-w-xs text-[12.5px] text-muted-foreground">Add the medicines you keep at the counter, with opening stock, price and expiry.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border/50">
              {items.map((item) => {
                const level = Math.min(100, Math.round((item.stock / Math.max(1, item.reorderAt * 3)) * 100));
                return (
                  <li key={item.id} className="grid grid-cols-1 gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_9rem_13rem] md:items-center md:gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", item.low ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary")}>
                        <Pill className="size-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold">{item.name}</p>
                        <p className="truncate text-[12px] text-muted-foreground">
                          {rupees(item.price)} / {item.unit}
                          {item.batch ? ` · batch ${item.batch}` : ""}
                          {item.expiry ? (
                            <span className={cn(item.expired ? "font-semibold text-destructive" : item.expiring ? "font-semibold text-warning" : "")}>
                              {` · ${item.expired ? "expired" : "exp"} ${expiryLabel(item.expiry)}`}
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </div>
                    <div>
                      <p className="flex items-baseline gap-1">
                        <span className={cn("text-[20px] font-semibold tabular-nums", item.low && "text-destructive")}>{item.stock}</span>
                        <span className="text-[12px] text-muted-foreground">{item.unit}</span>
                      </p>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className={cn("h-full rounded-full", item.low ? "bg-destructive" : level < 60 ? "bg-warning" : "bg-success")} style={{ width: `${Math.max(level, item.stock ? 4 : 0)}%` }} />
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">Reorder at {item.reorderAt}</p>
                    </div>
                    {canEdit ? (
                      <div className="flex items-center gap-2 md:justify-end">
                        <div className="flex items-center rounded-xl ring-1 ring-border">
                          <button type="button" aria-label={`Remove one ${item.unit} of ${item.name}`} disabled={item.stock <= 0 || quick.isPending} onClick={() => quick.mutate({ item, direction: "remove" })} className="grid size-9 place-items-center rounded-l-xl text-foreground/70 hover:bg-muted disabled:opacity-40">
                            <Minus className="size-4" />
                          </button>
                          <span className="w-px self-stretch bg-border" />
                          <button type="button" aria-label={`Add one ${item.unit} of ${item.name}`} disabled={quick.isPending} onClick={() => quick.mutate({ item, direction: "add" })} className="grid size-9 place-items-center rounded-r-xl text-foreground/70 hover:bg-muted disabled:opacity-40">
                            <Plus className="size-4" />
                          </button>
                        </div>
                        <Button type="button" size="sm" variant="outline" className="h-9 gap-1 rounded-xl" disabled={item.stock <= 0} onClick={() => setMoving({ item, direction: "remove" })}>
                          <ArrowUpRight className="size-3.5" />
                          Remove
                        </Button>
                        <Button type="button" size="sm" className="h-9 gap-1 rounded-xl" onClick={() => setMoving({ item, direction: "add" })}>
                          <ArrowDownLeft className="size-3.5" />
                          Add
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-1">
          <Card>
            <h2 className="text-[17px] font-semibold tracking-[-0.02em]">To reorder</h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">At or below the reorder level</p>
            <ul className="mt-4 space-y-3">
              {low.length === 0 ? <li className="text-[13px] text-muted-foreground">Everything is well stocked.</li> : null}
              {low.slice(0, 8).map((item) => (
                <li key={item.id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{item.name}</span>
                  <span className="text-[12.5px] tabular-nums text-destructive">
                    {item.stock} / {item.reorderAt}
                  </span>
                  {canEdit ? (
                    <button type="button" onClick={() => setMoving({ item, direction: "add" })} className="rounded-lg px-2 py-1 text-[12px] font-semibold text-primary hover:bg-primary/8">
                      Add
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <h2 className="text-[17px] font-semibold tracking-[-0.02em]">Stock activity</h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">Last 30 days</p>
            <ul className="mt-4 max-h-[28rem] space-y-3 overflow-y-auto">
              {(data.data?.moves ?? []).length === 0 ? <li className="text-[13px] text-muted-foreground">No stock changes yet.</li> : null}
              {(data.data?.moves ?? []).slice(0, 40).map((row) => (
                <li key={row.id} className="flex items-start gap-3">
                  <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg", row.qty > 0 ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive")}>
                    {row.qty > 0 ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[13px] font-medium">{row.itemName}</span>
                      <span className={cn("shrink-0 text-[13px] font-semibold tabular-nums", row.qty > 0 ? "text-success" : "text-destructive")}>{row.qty > 0 ? `+${row.qty}` : row.qty}</span>
                    </span>
                    <span className="block truncate text-[11.5px] text-muted-foreground">
                      {moveLabel(row.reason, row.note)}
                      {row.patientName ? ` · ${row.patientName}` : ""}
                      {row.amount ? ` · ${rupees(row.amount)}` : ""} · {row.byName} ·{" "}
                      {new Date(row.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <NewMedicine open={adding} onClose={() => setAdding(false)} onSaved={refresh} />
      <MoveStock key={moving ? `${moving.item.id}:${moving.direction}` : "none"} moving={moving} onClose={() => setMoving(null)} onSaved={refresh} />
    </Page>
  );
}

function moveLabel(reason: string, note: string | null) {
  if (reason === "purchase") return note === "Opening stock" ? "Opening stock" : "Stock in";
  if (reason === "sale") return "Sold";
  if (reason === "expired") return "Expired";
  return note?.startsWith("Damaged") ? "Damaged or lost" : "Count corrected";
}

function NewMedicine({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => unknown }) {
  const empty = { name: "", unit: "strip", price: "", reorderAt: "5", openingStock: "", batch: "", expiry: "" };
  const [form, setForm] = useState(empty);
  const save = useMutation({
    mutationFn: () => {
      const input: StockItemInput = {
        name: form.name,
        unit: form.unit || "strip",
        price: Number(form.price) || 0,
        reorderAt: Number(form.reorderAt) || 0,
        openingStock: Number(form.openingStock) || 0,
        batch: form.batch || null,
        expiry: form.expiry || null,
      };
      return opsApi.saveItem(null, input);
    },
    onSuccess: async () => {
      setForm(empty);
      onClose();
      await onSaved();
      toast.success("Medicine added.");
    },
    onError: (error) => toast.error(errorText(error)),
  });
  const set = (key: keyof typeof empty) => (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value });
  return (
    <Modal open={open} title="New medicine" description="It starts with the opening stock you enter." onClose={onClose}>
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <label className={cn(labelClass, "col-span-2")}>
          Medicine
          <Input value={form.name} onChange={set("name")} placeholder="Tab. Paracetamol 650mg" required />
        </label>
        <label className={labelClass}>
          Sold per
          <Input value={form.unit} onChange={set("unit")} placeholder="strip, bottle, tube" />
        </label>
        <label className={labelClass}>
          Price ₹ per unit
          <Input inputMode="decimal" value={form.price} onChange={set("price")} placeholder="30" />
        </label>
        <label className={labelClass}>
          Opening stock
          <Input inputMode="numeric" value={form.openingStock} onChange={set("openingStock")} placeholder="20" />
        </label>
        <label className={labelClass}>
          Reorder when below
          <Input inputMode="numeric" value={form.reorderAt} onChange={set("reorderAt")} />
        </label>
        <label className={labelClass}>
          Batch
          <Input value={form.batch} onChange={set("batch")} />
        </label>
        <label className={labelClass}>
          Expiry
          <Input type="date" value={form.expiry} onChange={set("expiry")} />
        </label>
        <div className="col-span-2 flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" className="rounded-xl" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="rounded-xl" disabled={save.isPending || !form.name.trim()}>
            Add medicine
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Add stock (a delivery) or remove stock (sold, expired, damaged), with a preview of the new count. */
function MoveStock({ moving, onClose, onSaved }: { moving: { item: StockItem; direction: Direction } | null; onClose: () => void; onSaved: () => unknown }) {
  const [direction, setDirection] = useState<Direction>(moving?.direction ?? "add");
  const [reason, setReason] = useState<RemoveReason>("sale");
  const [qty, setQty] = useState("1");
  const [patient, setPatient] = useState("");
  const [note, setNote] = useState("");
  const [batch, setBatch] = useState("");
  const [expiry, setExpiry] = useState("");
  const save = useMutation({
    mutationFn: () => {
      const amount = Number(qty) || 0;
      const item = moving!.item;
      if (direction === "add") return opsApi.move(item.id, { qty: amount, reason: "purchase", note: note || null, batch: batch || null, expiry: expiry || null });
      if (reason === "damaged") return opsApi.move(item.id, { qty: -amount, reason: "adjust", note: `Damaged or lost${note ? `: ${note}` : ""}` });
      return opsApi.move(item.id, { qty: amount, reason, patientName: reason === "sale" ? patient || null : null, note: note || null });
    },
    onSuccess: async () => {
      onClose();
      await onSaved();
      toast.success(direction === "add" ? "Stock added." : "Stock removed.");
    },
    onError: (error) => toast.error(errorText(error)),
  });
  if (!moving) return null;
  const { item } = moving;
  const amount = Number(qty) || 0;
  const after = direction === "add" ? item.stock + amount : item.stock - amount;
  return (
    <Modal open title={item.name} description={`${item.stock} ${item.unit} in stock · ${rupees(item.price)} each`} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <Segmented
          label="Stock"
          className="w-full [&>button]:flex-1 [&>button]:justify-center"
          value={direction}
          onChange={setDirection}
          options={[
            { value: "add", label: "Add stock" },
            { value: "remove", label: "Remove stock" },
          ]}
        />

        {direction === "remove" ? (
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Why">
            {(
              [
                ["sale", "Sold"],
                ["expired", "Expired"],
                ["damaged", "Damaged / lost"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={reason === value}
                onClick={() => setReason(value)}
                className={cn("rounded-xl px-2 py-2.5 text-[13px] font-medium ring-1 transition-colors", reason === value ? "bg-primary/8 text-primary ring-primary" : "ring-border hover:bg-muted")}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        <div>
          <p className="mb-2 text-[13px] font-medium text-foreground/80">Quantity ({item.unit})</p>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Less" onClick={() => setQty(String(Math.max(1, amount - 1)))} className="grid size-12 place-items-center rounded-xl ring-1 ring-border hover:bg-muted">
              <Minus className="size-4" />
            </button>
            <Input inputMode="numeric" value={qty} onChange={(event) => setQty(event.target.value.replace(/\D/g, ""))} className="h-12 flex-1 text-center text-lg font-semibold tabular-nums sm:h-12" aria-label="Quantity" autoFocus />
            <button type="button" aria-label="More" onClick={() => setQty(String(amount + 1))} className="grid size-12 place-items-center rounded-xl ring-1 ring-border hover:bg-muted">
              <Plus className="size-4" />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[5, 10, 20, 50].map((preset) => (
              <button key={preset} type="button" onClick={() => setQty(String(preset))} className="rounded-lg bg-muted px-2.5 py-1 text-[12px] font-medium hover:bg-muted/70">
                {preset}
              </button>
            ))}
          </div>
        </div>

        {direction === "add" ? (
          <div className="grid grid-cols-2 gap-3">
            <label className={labelClass}>
              Batch
              <Input value={batch} onChange={(event) => setBatch(event.target.value)} placeholder={item.batch ?? ""} />
            </label>
            <label className={labelClass}>
              Expiry
              <Input type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} />
            </label>
            <label className={cn(labelClass, "col-span-2")}>
              Supplier or bill no.
              <Input value={note} onChange={(event) => setNote(event.target.value)} />
            </label>
          </div>
        ) : reason === "sale" ? (
          <label className={labelClass}>
            Patient (optional)
            <Input value={patient} onChange={(event) => setPatient(event.target.value)} />
          </label>
        ) : (
          <label className={labelClass}>
            Note
            <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder={reason === "expired" ? "Batch, returned to supplier…" : "What happened"} />
          </label>
        )}

        <div className="flex items-center justify-between rounded-xl bg-muted/60 px-4 py-3 text-[13px]">
          <span className="text-muted-foreground">
            {item.stock} → <b className={cn("text-foreground", after < 0 && "text-destructive")}>{after}</b> {item.unit}
          </span>
          {direction === "remove" && reason === "sale" ? <b>{rupees(amount * item.price)}</b> : null}
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="rounded-xl" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="rounded-xl" disabled={save.isPending || amount <= 0 || after < 0}>
            {direction === "add" ? `Add ${amount}` : `Remove ${amount}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
