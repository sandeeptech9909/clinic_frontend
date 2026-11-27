"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { opsApi, pharmacyQuery, type StockItem, type StockItemInput } from "@/api/care/care.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Input, labelClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote, PanelHead, Segmented, StatCard } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, History, IndianRupee, Minus, Package, Pill, Plus, Search, ShoppingCart } from "lucide-react";
import { useState } from "react";

const rupees = (value: number) => `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const errorText = (error: unknown) => (error instanceof ApiError ? error.message : "Could not save. Try again.");
type Move = { item: StockItem; reason: "sale" | "purchase" | "adjust" | "expired" };

/** Medicines at the clinic's own counter: what is in stock, sales, and what to reorder. */
export function PharmacyScreen() {
  const session = useQuery(sessionQuery);
  const canEdit = session.data?.role === "owner" || session.data?.role === "receptionist" || session.data?.soloDesk === true;
  const data = useQuery(pharmacyQuery);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "low" | "expiring">("all");
  const [adding, setAdding] = useState(false);
  const [move, setMove] = useState<Move | null>(null);
  const [tab, setTab] = useState<"stock" | "log">("stock");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["pharmacy"] });

  const items = (data.data?.items ?? []).filter(
    (item) =>
      item.name.toLowerCase().includes(search.trim().toLowerCase()) && (filter === "all" || (filter === "low" ? item.low : item.expiring)),
  );

  return (
    <Page>
      <h1 className="sr-only">Pharmacy stock</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Package} label="Medicines" value={data.data?.summary.items} loading={data.isPending} hint={data.data ? `Stock worth ${rupees(data.data.summary.stockValue)}` : undefined} />
        <StatCard icon={AlertTriangle} tone={data.data?.summary.low ? "bad" : "default"} label="Low stock" value={data.data?.summary.low} loading={data.isPending} hint="At or below reorder level" />
        <StatCard icon={AlertTriangle} tone="warn" label="Expiring in 60 days" value={data.data?.summary.expiring} loading={data.isPending} hint="Sell first or return" />
        <StatCard icon={IndianRupee} tone="good" label="Sales, 30 days" value={data.data ? rupees(data.data.summary.salesThisMonth) : undefined} loading={data.isPending} hint={data.data ? `${rupees(data.data.summary.salesRecent)} today and yesterday` : undefined} />
      </div>

      <section className="rounded-2xl border border-border/60 bg-card shadow-card">
        <div className="space-y-3 border-b border-border/60 p-4 sm:px-5">
          <PanelHead
            icon={Pill}
            title="Medicine stock"
            hint="Sell from here; stock goes down by itself"
            action={
              <>
                <Segmented
                  label="View"
                  value={tab}
                  onChange={setTab}
                  options={[
                    { value: "stock", label: "Stock" },
                    { value: "log", label: "History" },
                  ]}
                />
                {canEdit ? (
                  <Button type="button" size="sm" className="rounded-xl" onClick={() => setAdding(true)}>
                    <Plus className="size-3.5" />
                    Add medicine
                  </Button>
                ) : null}
              </>
            }
          />
          {tab === "stock" ? (
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-48 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" placeholder="Search medicine" value={search} onChange={(event) => setSearch(event.target.value)} />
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
          ) : null}
        </div>

        {data.isPending ? (
          <div className="p-4">
            <Skeleton className="h-40 rounded-2xl" />
          </div>
        ) : tab === "log" ? (
          <ul className="divide-y divide-border/60">
            {(data.data?.moves ?? []).map((row) => (
              <li key={row.id} className="flex items-center gap-3 px-4 py-2.5 text-sm sm:px-5">
                <span className={cn("w-14 shrink-0 text-right font-semibold tabular-nums", row.qty < 0 ? "text-destructive" : "text-success")}>{row.qty > 0 ? `+${row.qty}` : row.qty}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{row.itemName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {row.reason}
                    {row.patientName ? ` · ${row.patientName}` : ""}
                    {row.note ? ` · ${row.note}` : ""} · {row.byName}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {row.amount ? `${rupees(row.amount)} · ` : ""}
                  {new Date(row.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}
                </span>
              </li>
            ))}
            {data.data?.moves.length === 0 ? (
              <li>
                <EmptyNote icon={History} title="No stock changes yet" />
              </li>
            ) : null}
          </ul>
        ) : items.length === 0 ? (
          <EmptyNote icon={Pill} title={data.data?.items.length ? "Nothing matches" : "No medicines yet"} hint="Add the medicines you keep at the counter, with opening stock and price." />
        ) : (
          <ul className="divide-y divide-border/60">
            {items.map((item) => (
              <li key={item.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{item.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {rupees(item.price)} / {item.unit}
                    {item.batch ? ` · batch ${item.batch}` : ""}
                    {item.expiry ? ` · exp ${item.expiry.slice(5, 7)}/${item.expiry.slice(2, 4)}` : ""}
                    {item.expired ? <span className="ml-1 font-semibold text-destructive">expired</span> : item.expiring ? <span className="ml-1 font-semibold text-warning">expiring</span> : null}
                  </p>
                </div>
                <span className={cn("w-fit rounded-full px-2.5 py-1 text-xs font-bold tabular-nums", item.low ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success")}>
                  {item.stock} {item.unit}
                </span>
                {canEdit ? (
                  <div className="flex gap-1.5">
                    <Button type="button" size="sm" className="rounded-xl" disabled={item.stock <= 0} onClick={() => setMove({ item, reason: "sale" })}>
                      <ShoppingCart className="size-3.5" />
                      Sell
                    </Button>
                    <Button type="button" size="sm" variant="outline" className="rounded-xl" onClick={() => setMove({ item, reason: "purchase" })}>
                      <Plus className="size-3.5" />
                      Stock in
                    </Button>
                    <Button type="button" size="sm" variant="ghost" aria-label="Correct the count" className="rounded-xl" onClick={() => setMove({ item, reason: "adjust" })}>
                      <Minus className="size-3.5" />
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <AddMedicine open={adding} onClose={() => setAdding(false)} onSaved={refresh} />
      <MoveStock move={move} onClose={() => setMove(null)} onSaved={refresh} />
    </Page>
  );
}

function AddMedicine({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => unknown }) {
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
    <Modal open={open} title="Add medicine" onClose={onClose}>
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
          Reorder at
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
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="outline" className="rounded-xl" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="rounded-xl" disabled={save.isPending || !form.name.trim()}>
            Add
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function MoveStock({ move, onClose, onSaved }: { move: Move | null; onClose: () => void; onSaved: () => unknown }) {
  const [qty, setQty] = useState("1");
  const [patient, setPatient] = useState("");
  const [note, setNote] = useState("");
  const [expiry, setExpiry] = useState("");
  const save = useMutation({
    mutationFn: () => {
      const amount = Number(qty) || 0;
      // "Correct the count" takes the new count and sends the difference.
      const delta = move!.reason === "adjust" ? amount - move!.item.stock : amount;
      return opsApi.move(move!.item.id, { qty: delta, reason: move!.reason, patientName: patient || null, note: note || null, expiry: expiry || null });
    },
    onSuccess: async () => {
      setQty("1");
      setPatient("");
      setNote("");
      setExpiry("");
      onClose();
      await onSaved();
      toast.success("Stock updated.");
    },
    onError: (error) => toast.error(errorText(error)),
  });
  if (!move) return null;
  const title = move.reason === "sale" ? `Sell ${move.item.name}` : move.reason === "purchase" ? `Stock in: ${move.item.name}` : `Correct count: ${move.item.name}`;
  const amount = (Number(qty) || 0) * move.item.price;
  return (
    <Modal open title={title} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <p className="text-xs text-muted-foreground">
          In stock: <b className="text-foreground">{move.item.stock} {move.item.unit}</b>
        </p>
        <label className={labelClass}>
          {move.reason === "adjust" ? "Actual count on the shelf" : `Quantity (${move.item.unit})`}
          <Input inputMode="numeric" value={qty} onChange={(event) => setQty(event.target.value.replace(/\D/g, ""))} autoFocus />
        </label>
        {move.reason === "sale" ? (
          <>
            <label className={labelClass}>
              Patient (optional)
              <Input value={patient} onChange={(event) => setPatient(event.target.value)} />
            </label>
            <p className="rounded-xl bg-muted/50 px-3 py-2 text-sm">
              Amount: <b>{rupees(amount)}</b>
            </p>
          </>
        ) : null}
        {move.reason === "purchase" ? (
          <label className={labelClass}>
            New expiry (optional)
            <Input type="date" value={expiry} onChange={(event) => setExpiry(event.target.value)} />
          </label>
        ) : null}
        <label className={labelClass}>
          Note
          <Input value={note} onChange={(event) => setNote(event.target.value)} placeholder={move.reason === "purchase" ? "Supplier, bill no." : ""} />
        </label>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="rounded-xl" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="rounded-xl" disabled={save.isPending || qty === ""}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
