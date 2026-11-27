"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { opsApi, packagesQuery, type CarePackage, type PackageInput } from "@/api/care/care.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Input, labelClass, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote, PanelHead, Segmented, StatCard } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeIndianRupee, Boxes, CalendarClock, Check, IdCard, Pencil, Plus, Users } from "lucide-react";
import { useState } from "react";

const rupees = (value: number) => `₹${value.toLocaleString("en-IN")}`;
const dateLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const errorText = (error: unknown) => (error instanceof ApiError ? error.message : "Could not save. Try again.");

const EXAMPLES: PackageInput[] = [
  { name: "Family health card", price: 2999, visits: 12, validityDays: 365, members: 4, discountPercent: 10, description: "12 visits a year for up to 4 family members, 10% off tests.", active: true },
  { name: "Senior care plan", price: 1999, visits: 6, validityDays: 180, members: 1, discountPercent: 15, description: "Monthly BP and sugar check with the doctor.", active: true },
];

/** Packages the clinic sells (a family card, a course) and the memberships sold. */
export function PackagesScreen() {
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const data = useQuery(packagesQuery);
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<{ id: string | null; draft: PackageInput } | null>(null);
  const [filter, setFilter] = useState<"active" | "all">("active");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["packages"] });
  const save = useMutation({
    mutationFn: () => opsApi.savePackage(editing!.id, editing!.draft),
    onSuccess: async () => {
      setEditing(null);
      await refresh();
      toast.success("Package saved.");
    },
    onError: (error) => toast.error(errorText(error)),
  });
  const use = useMutation({
    mutationFn: (input: { id: string; name: string }) => opsApi.useVisit(input.id, input.name),
    onSuccess: async () => {
      await refresh();
      toast.success("Visit ticked off.");
    },
    onError: (error) => toast.error(errorText(error)),
  });
  const cancel = useMutation({ mutationFn: (id: string) => opsApi.cancel(id), onSuccess: refresh, onError: (error) => toast.error(errorText(error)) });

  const memberships = (data.data?.memberships ?? []).filter((row) => filter === "all" || row.state === "active");

  return (
    <Page>
      <h1 className="sr-only">Packages and memberships</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={IdCard} label="Active memberships" value={data.data?.summary.active} loading={data.isPending} hint="Cards in use" />
        <StatCard icon={CalendarClock} tone="warn" label="Ending in 30 days" value={data.data?.summary.expiringSoon} loading={data.isPending} hint="Good time to renew" />
        <StatCard icon={BadgeIndianRupee} tone="good" label="Sold this month" value={data.data ? rupees(data.data.summary.soldThisMonth) : undefined} loading={data.isPending} hint="Memberships sold" />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <section className="rounded-2xl border border-border/60 bg-card p-4 shadow-card sm:p-5">
          <PanelHead
            icon={Boxes}
            title="What you sell"
            hint="Cards and courses"
            action={
              isOwner ? (
                <Button type="button" size="sm" className="rounded-xl" onClick={() => setEditing({ id: null, draft: { ...EXAMPLES[0]!, name: "" } })}>
                  <Plus className="size-3.5" />
                  New
                </Button>
              ) : null
            }
          />
          <div className="mt-4 space-y-2.5">
            {data.isPending ? <Skeleton className="h-24 rounded-2xl" /> : null}
            {(data.data?.packages ?? []).map((row) => (
              <PackageRow key={row.id} row={row} onEdit={isOwner ? () => setEditing({ id: row.id, draft: { ...row } }) : undefined} />
            ))}
            {data.data && data.data.packages.length === 0 ? (
              <div className="space-y-2">
                <EmptyNote icon={Boxes} title="No packages yet" hint={isOwner ? "Start from an example and change it to suit your clinic." : "The owner creates packages."} />
                {isOwner
                  ? EXAMPLES.map((example) => (
                      <button
                        key={example.name}
                        type="button"
                        onClick={() => setEditing({ id: null, draft: example })}
                        className="block w-full rounded-xl border border-dashed border-border p-3 text-left text-sm hover:border-primary/50"
                      >
                        <span className="font-semibold">{example.name}</span> · {rupees(example.price)}
                        <span className="block text-xs text-muted-foreground">{example.description}</span>
                      </button>
                    ))
                  : null}
              </div>
            ) : null}
          </div>
        </section>

        <section className="rounded-2xl border border-border/60 bg-card shadow-card">
          <PanelHead
            icon={Users}
            title="Memberships"
            hint="Sell from the patient's file → Specialty care → Membership"
            className="border-b border-border/60 p-4 sm:px-5"
            action={
              <Segmented
                label="Show"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "active", label: "Active" },
                  { value: "all", label: "All" },
                ]}
              />
            }
          />
          <ul className="divide-y divide-border/60">
            {memberships.map((card) => (
              <li key={card.id} className="flex flex-col gap-3 p-4 sm:px-5 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {card.holderName} <span className="font-mono text-xs text-muted-foreground">••{card.phoneLast4}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {card.packageName} · till {dateLabel(card.endsOn)} · {card.memberNames.join(", ")}
                  </p>
                </div>
                <span className={cn("w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold", card.state === "active" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground")}>
                  {card.state === "active" ? (card.left == null ? `${card.used} used` : `${card.left} of ${card.visitsTotal} left`) : card.state.replace("_", " ")}
                </span>
                {card.state === "active" ? (
                  <div className="flex flex-wrap gap-1.5">
                    {card.memberNames.map((name) => (
                      <Button key={name} type="button" size="sm" variant="outline" className="rounded-xl" disabled={use.isPending} onClick={() => use.mutate({ id: card.id, name })}>
                        <Check className="size-3.5" />
                        {name.split(" ")[0]}
                      </Button>
                    ))}
                    {isOwner ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="rounded-xl text-muted-foreground"
                        onClick={() => {
                          if (window.confirm(`Cancel ${card.holderName}'s ${card.packageName}?`)) cancel.mutate(card.id);
                        }}
                      >
                        Cancel
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
            {data.data && memberships.length === 0 ? (
              <li>
                <EmptyNote icon={IdCard} title="No memberships" hint="Open a patient, go to Specialty care → Membership, and sell a package." />
              </li>
            ) : null}
          </ul>
        </section>
      </div>

      <Modal open={editing !== null} title={editing?.id ? "Edit package" : "New package"} onClose={() => setEditing(null)}>
        {editing ? (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            <label className={cn(labelClass, "sm:col-span-2")}>
              Name
              <Input value={editing.draft.name} onChange={(event) => setEditing({ ...editing, draft: { ...editing.draft, name: event.target.value } })} placeholder="Family health card" required />
            </label>
            <NumberField label="Price ₹" value={editing.draft.price} onChange={(price) => setEditing({ ...editing, draft: { ...editing.draft, price } })} />
            <NumberField label="Valid for (days)" value={editing.draft.validityDays} onChange={(validityDays) => setEditing({ ...editing, draft: { ...editing.draft, validityDays } })} />
            <label className={labelClass}>
              Free visits (empty = unlimited)
              <Input
                inputMode="numeric"
                value={editing.draft.visits ?? ""}
                onChange={(event) => setEditing({ ...editing, draft: { ...editing.draft, visits: event.target.value === "" ? null : Number(event.target.value) || 1 } })}
              />
            </label>
            <NumberField label="People on one card" value={editing.draft.members} onChange={(members) => setEditing({ ...editing, draft: { ...editing.draft, members } })} />
            <NumberField label="Discount on other services %" value={editing.draft.discountPercent} onChange={(discountPercent) => setEditing({ ...editing, draft: { ...editing.draft, discountPercent } })} />
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={editing.draft.active} onChange={(event) => setEditing({ ...editing, draft: { ...editing.draft, active: event.target.checked } })} />
              On sale
            </label>
            <label className={cn(labelClass, "sm:col-span-2")}>
              What's included
              <Textarea rows={2} value={editing.draft.description ?? ""} onChange={(event) => setEditing({ ...editing, draft: { ...editing.draft, description: event.target.value } })} />
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl" disabled={save.isPending}>
                Save package
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </Page>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className={labelClass}>
      {label}
      <Input inputMode="numeric" value={String(value)} onChange={(event) => onChange(Number(event.target.value.replace(/\D/g, "")) || 0)} />
    </label>
  );
}

function PackageRow({ row, onEdit }: { row: CarePackage; onEdit?: () => void }) {
  return (
    <div className={cn("rounded-2xl border p-3.5", row.active ? "border-border/70" : "border-border/50 bg-muted/30 opacity-70")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{row.name}</p>
          <p className="text-xs text-muted-foreground">
            {row.visits == null ? "Unlimited visits" : `${row.visits} visits`} · {row.validityDays} days · {row.members} {row.members === 1 ? "person" : "people"}
            {row.discountPercent ? ` · ${row.discountPercent}% off` : ""}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-sm font-bold tabular-nums text-primary">{rupees(row.price)}</span>
          {onEdit ? (
            <button type="button" aria-label={`Edit ${row.name}`} onClick={onEdit} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
              <Pencil className="size-3.5" />
            </button>
          ) : null}
        </div>
      </div>
      {row.description ? <p className="mt-1.5 text-xs text-muted-foreground">{row.description}</p> : null}
    </div>
  );
}
