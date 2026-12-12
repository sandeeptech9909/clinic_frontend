"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { labProfileQuery, labRatesQuery, saveLabMaterials, saveLabRate, type DentalRate } from "@/api/dental-lab/dental-lab.api";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gem, IndianRupee, Pencil, Plus, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { inr, warrantyWords } from "./case-parts";

const UNIT_WORD: Record<DentalRate["unit"], string> = { tooth: "tooth", arch: "arch", set: "set", piece: "piece" };
const selectClass = "h-9 shrink-0 rounded-lg border border-border bg-card px-2.5 text-sm font-medium sm:h-9";
type View = "active" | "all" | "hidden";

/** The lab's price list (work, material, rate per unit) and the materials it works in. */
export function LabPricesScreen() {
  const session = useQuery(sessionQuery);
  const rates = useQuery(labRatesQuery);
  const profile = useQuery(labProfileQuery);
  const queryClient = useQueryClient();
  const [edit, setEdit] = useState<DentalRate | "new" | null>(null);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("active");
  const [materialsOpen, setMaterialsOpen] = useState(false);
  const owner = session.data?.role === "owner";
  const materials = profile.data?.materials ?? [];
  const rateList = useMemo(() => rates.data?.rates ?? [], [rates.data?.rates]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rateList
      .filter((rate) => (view === "all" ? true : view === "active" ? rate.active : !rate.active))
      .filter((rate) => !q || [rate.name, rate.material ?? "", UNIT_WORD[rate.unit]].some((value) => value.toLowerCase().includes(q)));
  }, [rateList, search, view]);

  return (
    <Page className="min-h-0 gap-0 p-0">
      <h1 className="sr-only">Price list</h1>

      <Panel className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-card">
        <div className="flex min-w-0 shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative min-w-0 w-full flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-9 rounded-lg pl-9 sm:h-9"
              placeholder="Search item or material…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search price list"
            />
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <select className={cn(selectClass, "min-w-0 flex-1 sm:flex-none")} value={view} onChange={(event) => setView(event.target.value as View)} aria-label="Show rates">
              <option value="active">Active</option>
              <option value="all">All</option>
              <option value="hidden">Hidden</option>
            </select>
            <Button type="button" variant="outline" className="h-9 shrink-0 gap-1.5 rounded-lg sm:h-9" onClick={() => setMaterialsOpen(true)}>
              {owner ? <Plus className="size-4" /> : <Gem className="size-4" />}
              <span className="hidden sm:inline">{owner ? "Add material" : "Materials"}</span>
            </Button>
            {owner ? (
              <Button type="button" className="h-9 shrink-0 gap-1.5 rounded-lg sm:h-9" onClick={() => setEdit("new")}>
                <Plus className="size-4" />
                <span className="hidden sm:inline">Add item</span>
                <span className="sm:hidden">Add</span>
              </Button>
            ) : null}
          </div>
        </div>

        {rates.isPending ? (
          <Skeleton className="min-h-0 flex-1 rounded-lg" />
        ) : rows.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border">
            <EmptyNote
              icon={IndianRupee}
              title={rateList.length === 0 ? "No prices yet" : "Nothing here"}
              hint={rateList.length === 0 ? "Add your items: PFM crown, zirconia crown, bridge unit, denture…" : "Try another filter or spelling."}
            />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border [-webkit-overflow-scrolling:touch]">
            <table className="w-full min-w-[420px] border-separate border-spacing-0 text-sm md:min-w-[780px]">
              <thead className="sticky top-0 z-10 bg-muted text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="w-10 border-b border-border px-2 py-2 sm:w-12 sm:px-3">No.</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Item</th>
                  <th className="hidden border-b border-border px-3 py-2 sm:table-cell">Material</th>
                  <th className="border-b border-border px-2 py-2 text-right sm:px-3">Rate</th>
                  <th className="hidden border-b border-border px-3 py-2 md:table-cell">Warranty</th>
                  <th className="hidden border-b border-border px-3 py-2 md:table-cell">Status</th>
                  {owner ? <th className="sticky right-0 z-20 border-b border-border bg-muted px-2 py-2 text-right sm:px-3">Action</th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((rate, index) => (
                  <tr
                    key={rate.id}
                    className={cn("group hover:bg-muted/50", owner && "cursor-pointer")}
                    onClick={owner ? () => setEdit(rate) : undefined}
                  >
                    <td className="border-b border-border px-2 py-2 tabular-nums text-muted-foreground sm:px-3">{index + 1}</td>
                    <td className="border-b border-border px-2 py-2 font-semibold sm:px-3">
                      <span className={rate.active ? "" : "text-muted-foreground line-through"}>{rate.name}</span>
                      <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground sm:hidden">{rate.material || "No material"}</span>
                    </td>
                    <td className="hidden border-b border-border px-3 py-2 text-muted-foreground sm:table-cell">{rate.material || "—"}</td>
                    <td className="border-b border-border px-2 py-2 text-right tabular-nums sm:px-3">
                      <span className="font-semibold">{inr(rate.rate)}</span>
                      <span className="text-xs text-muted-foreground"> / {UNIT_WORD[rate.unit]}</span>
                    </td>
                    <td className="hidden border-b border-border px-3 py-2 text-xs text-muted-foreground md:table-cell">{warrantyWords(rate.warrantyMonths)}</td>
                    <td className="hidden border-b border-border px-3 py-2 md:table-cell">
                      <span
                        className={cn(
                          "inline-flex rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
                          rate.active ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground",
                        )}
                      >
                        {rate.active ? "Active" : "Hidden"}
                      </span>
                    </td>
                    {owner ? (
                      <td className="sticky right-0 border-b border-border bg-card px-2 py-2 text-right group-hover:bg-muted/50 sm:px-3">
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 gap-1 rounded-lg px-2 sm:gap-1.5 sm:px-3"
                          onClick={(event) => {
                            event.stopPropagation();
                            setEdit(rate);
                          }}
                        >
                          <Pencil className="size-3.5" />
                          <span className="sr-only sm:not-sr-only">Edit</span>
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <MaterialsModal
        open={materialsOpen}
        onClose={() => setMaterialsOpen(false)}
        owner={owner}
        materials={materials}
        suggested={profile.data?.suggestedMaterials ?? []}
        loading={profile.isPending}
        usage={rateList}
      />

      {edit ? (
        <RateModal
          rate={edit === "new" ? null : edit}
          materials={materials}
          onClose={() => setEdit(null)}
          onAddMaterial={() => setMaterialsOpen(true)}
          onDone={() => void queryClient.invalidateQueries({ queryKey: ["dental-lab"] })}
        />
      ) : null}
    </Page>
  );
}

function MaterialsModal({
  open,
  onClose,
  owner,
  materials,
  suggested,
  loading,
  usage,
}: {
  open: boolean;
  onClose: () => void;
  owner: boolean;
  materials: string[];
  suggested: string[];
  loading: boolean;
  usage: DentalRate[];
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: saveLabMaterials,
    onSuccess: (data) => {
      queryClient.setQueryData(labProfileQuery.queryKey, data);
      setDraft("");
      setError("");
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not save."),
  });
  const add = () => {
    const name = draft.trim().replace(/\s+/g, " ");
    if (name.length < 2) return setError("Enter the material's name.");
    if (materials.some((row) => row.toLowerCase() === name.toLowerCase())) return setError("It is already in the list.");
    save.mutate([...materials, name]);
  };
  const missing = suggested.filter((name) => !materials.some((row) => row.toLowerCase() === name.toLowerCase()));
  const count = (name: string) => usage.filter((rate) => rate.material === name).length;

  return (
    <Modal
      placement="right"
      open={open}
      title="Materials"
      description="What your lab works in. Used when you price work."
      onClose={onClose}
      footer={
        <Button type="button" className="h-10 w-full rounded-lg" onClick={onClose}>
          Done
        </Button>
      }
    >
      {loading ? (
        <Skeleton className="h-40 rounded-lg" />
      ) : (
        <div className="flex flex-col gap-5">
          {owner ? (
            <form
              className="flex flex-col gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                add();
              }}
            >
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Add material</p>
              <div className="flex gap-2">
                <Input
                  className="h-10 rounded-lg"
                  value={draft}
                  maxLength={60}
                  placeholder="e.g. Lava zirconia"
                  aria-label="New material name"
                  onChange={(event) => {
                    setDraft(event.target.value);
                    if (error) setError("");
                  }}
                />
                <Button type="submit" className="h-10 shrink-0 gap-1.5 rounded-lg" disabled={save.isPending}>
                  <Plus className="size-4" />
                  Add
                </Button>
              </div>
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </form>
          ) : null}

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Your list</p>
              <span className="text-xs tabular-nums text-muted-foreground">{materials.length}</span>
            </div>
            {materials.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border px-3 py-8 text-center">
                <Gem className="mx-auto size-6 text-muted-foreground/50" />
                <p className="mt-2 text-sm font-medium">No materials yet</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{owner ? "Add zirconia, E-max, PFM…" : "Ask the owner to add materials."}</p>
              </div>
            ) : (
              <ul className="overflow-hidden rounded-lg border border-border">
                {materials.map((name, index) => {
                  const used = count(name);
                  return (
                    <li
                      key={name}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5",
                        index > 0 && "border-t border-border",
                      )}
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                        <Gem className="size-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{name}</span>
                        <span className="block text-xs text-muted-foreground">{used ? `On ${used} price${used === 1 ? "" : "s"}` : "Not on price list yet"}</span>
                      </span>
                      {owner ? (
                        <button
                          type="button"
                          className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          aria-label={`Remove ${name}`}
                          disabled={save.isPending}
                          onClick={() => save.mutate(materials.filter((row) => row !== name))}
                        >
                          <X className="size-3.5" />
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {owner && missing.length ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Quick add</p>
              <div className="flex flex-wrap gap-1.5">
                {missing.map((name) => (
                  <button
                    key={name}
                    type="button"
                    disabled={save.isPending}
                    onClick={() => save.mutate([...materials, name])}
                    className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary"
                  >
                    <Plus className="size-3" /> {name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

const WARRANTY_PRESETS = [3, 6, 12, 24, 36, 60, 84, 120] as const;

function RateModal({
  rate,
  materials,
  onClose,
  onAddMaterial,
  onDone,
}: {
  rate: DentalRate | null;
  materials: string[];
  onClose: () => void;
  onAddMaterial: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState(rate?.name ?? "");
  const [material, setMaterial] = useState(rate?.material ?? "");
  const [unit, setUnit] = useState<DentalRate["unit"]>(rate?.unit ?? "tooth");
  const [price, setPrice] = useState(rate ? String(rate.rate) : "");
  const [active, setActive] = useState(rate?.active ?? true);
  const initialMonths = rate?.warrantyMonths ?? null;
  const [warrantyPick, setWarrantyPick] = useState(() => {
    if (!initialMonths) return "";
    return WARRANTY_PRESETS.includes(initialMonths as (typeof WARRANTY_PRESETS)[number]) ? String(initialMonths) : "custom";
  });
  const [customMonths, setCustomMonths] = useState(() =>
    initialMonths && !WARRANTY_PRESETS.includes(initialMonths as (typeof WARRANTY_PRESETS)[number]) ? String(initialMonths) : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fieldSelect = "h-10 w-full rounded-lg border border-border bg-card px-3 text-sm";
  const warrantyMonths = (() => {
    if (warrantyPick === "custom") {
      const months = Number(customMonths);
      return Number.isInteger(months) && months > 0 ? months : null;
    }
    const months = Number(warrantyPick);
    return Number.isInteger(months) && months > 0 ? months : null;
  })();
  const save = async () => {
    if (name.trim().length < 2) return setError("Enter the item's name.");
    if (warrantyPick === "custom") {
      const months = Number(customMonths);
      if (!Number.isInteger(months) || months < 1 || months > 240) return setError("Custom warranty: enter 1–240 months.");
    }
    setBusy(true);
    setError("");
    try {
      await saveLabRate(rate?.id ?? null, { name: name.trim(), material: material.trim() || null, unit, rate: Number(price) || 0, active, warrantyMonths });
      onDone();
      onClose();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      title={rate ? "Edit item" : "Add item"}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-destructive">{error}</p>
          <Button className="rounded-lg" onClick={() => void save()} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Item">
          <Input className="h-10 rounded-lg" value={name} maxLength={80} placeholder="Zirconia crown" onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Material (optional)" hint={materials.length === 0 ? "Add a material first if you bill by material." : undefined}>
          <div className="flex gap-2">
            <select className={cn(fieldSelect, "min-w-0 flex-1")} value={material} onChange={(event) => setMaterial(event.target.value)}>
              <option value="">No material</option>
              {[...new Set([...materials, ...(material && !materials.includes(material) ? [material] : [])])].map((row) => (
                <option key={row} value={row}>
                  {row}
                </option>
              ))}
            </select>
            <Button type="button" variant="outline" className="h-10 shrink-0 gap-1 rounded-lg px-2.5" title="Add material" onClick={onAddMaterial}>
              <Plus className="size-4" />
              <span className="hidden sm:inline">Add</span>
            </Button>
          </div>
        </Field>
        <Field label="Price (₹)">
          <Input className="h-10 rounded-lg" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value.replace(/[^\d.]/g, ""))} />
        </Field>
        <Field label="Per">
          <select className={fieldSelect} value={unit} onChange={(event) => setUnit(event.target.value as DentalRate["unit"])}>
            <option value="tooth">Tooth / unit</option>
            <option value="arch">Arch</option>
            <option value="set">Set</option>
            <option value="piece">Piece</option>
          </select>
        </Field>
        <Field label="Warranty" hint="From delivery. A cracked or failed piece in this time is replaced free." className="sm:col-span-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <select
              className={fieldSelect}
              value={warrantyPick}
              onChange={(event) => {
                setWarrantyPick(event.target.value);
                if (event.target.value !== "custom") setCustomMonths("");
              }}
            >
              <option value="">No warranty</option>
              {WARRANTY_PRESETS.map((months) => (
                <option key={months} value={months}>
                  {warrantyWords(months)}
                </option>
              ))}
              <option value="custom">Custom…</option>
            </select>
            {warrantyPick === "custom" ? (
              <Input
                className="h-10 rounded-lg"
                inputMode="numeric"
                value={customMonths}
                placeholder="Months (1–240)"
                aria-label="Custom warranty in months"
                onChange={(event) => setCustomMonths(event.target.value.replace(/\D/g, "").slice(0, 3))}
              />
            ) : null}
          </div>
        </Field>
      </div>
      {rate ? (
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} /> Show in new cases
        </label>
      ) : null}
    </Modal>
  );
}
