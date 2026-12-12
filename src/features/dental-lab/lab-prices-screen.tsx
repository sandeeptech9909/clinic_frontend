"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { labProfileQuery, labRatesQuery, saveLabMaterials, saveLabRate, type DentalRate } from "@/api/dental-lab/dental-lab.api";
import { Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote, PanelHead } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gem, IndianRupee, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { inr, warrantyWords } from "./case-parts";

const UNIT_WORD: Record<DentalRate["unit"], string> = { tooth: "tooth", arch: "arch", set: "set", piece: "piece" };

/** The lab's price list (work, material, rate per unit) and the materials it works in. */
export function LabPricesScreen() {
  const session = useQuery(sessionQuery);
  const rates = useQuery(labRatesQuery);
  const profile = useQuery(labProfileQuery);
  const queryClient = useQueryClient();
  const [edit, setEdit] = useState<DentalRate | "new" | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const owner = session.data?.role === "owner";
  const materials = profile.data?.materials ?? [];
  const rateList = useMemo(() => rates.data?.rates ?? [], [rates.data?.rates]);
  const shown = filter === "all" ? rateList : rateList.filter((rate) => (rate.material ?? "") === (filter === "none" ? "" : filter));
  const usedMaterials = [...new Set(rateList.map((rate) => rate.material).filter(Boolean) as string[])];

  return (
    <Page>
      <PageHeader title="Price list" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHead
            icon={IndianRupee}
            title="Work and rates"
            hint="Per tooth, arch, set or piece. A clinic can have its own special rate (Clinics page)."
            action={
              owner ? (
                <Button size="sm" onClick={() => setEdit("new")}>
                  <Plus className="size-4" /> Add work
                </Button>
              ) : null
            }
          />
          {usedMaterials.length > 1 ? (
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter by material">
              {["all", ...usedMaterials].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFilter(value)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${filter === value ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted/50"}`}
                >
                  {value === "all" ? `All (${rateList.length})` : value}
                </button>
              ))}
            </div>
          ) : null}
          {rates.isPending ? (
            <Skeleton className="mt-4 h-32 rounded-xl" />
          ) : rateList.length === 0 ? (
            <EmptyNote icon={IndianRupee} title="No prices yet" hint="Add your work: PFM crown, zirconia crown, bridge unit, denture…" />
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[460px] text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-2 font-medium">Work</th>
                    <th className="py-2 font-medium">Material</th>
                    <th className="py-2 font-medium">Warranty</th>
                    <th className="py-2 text-right font-medium">Rate</th>
                    {owner ? <th className="w-14 py-2" /> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {shown.map((rate) => (
                    <tr key={rate.id} className={rate.active ? "" : "text-muted-foreground"}>
                      <td className="py-2.5">
                        <span className={rate.active ? "font-medium" : "line-through"}>{rate.name}</span>
                        {!rate.active ? <span className="ml-2 text-xs">hidden</span> : null}
                      </td>
                      <td className="py-2.5 text-muted-foreground">{rate.material ?? "-"}</td>
                      <td className="py-2.5 text-muted-foreground">{warrantyWords(rate.warrantyMonths)}</td>
                      <td className="py-2.5 text-right tabular-nums">
                        <span className="font-semibold">{inr(rate.rate)}</span>
                        <span className="text-xs text-muted-foreground"> / {UNIT_WORD[rate.unit]}</span>
                      </td>
                      {owner ? (
                        <td className="py-2.5 text-right">
                          <Button size="xs" variant="ghost" onClick={() => setEdit(rate)}>
                            Edit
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
        <MaterialsPanel owner={owner} materials={materials} suggested={profile.data?.suggestedMaterials ?? []} loading={profile.isPending} usage={rateList} />
      </div>
      {edit ? (
        <RateModal
          rate={edit === "new" ? null : edit}
          materials={materials}
          onClose={() => setEdit(null)}
          onDone={() => void queryClient.invalidateQueries({ queryKey: ["dental-lab"] })}
        />
      ) : null}
    </Page>
  );
}

function MaterialsPanel({ owner, materials, suggested, loading, usage }: { owner: boolean; materials: string[]; suggested: string[]; loading: boolean; usage: DentalRate[] }) {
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
    <Panel>
      <PanelHead icon={Gem} title="Materials" hint="What you work in. Pick one for each work on the price list." />
      {loading ? (
        <Skeleton className="mt-4 h-24 rounded-xl" />
      ) : (
        <>
          {materials.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No materials yet.</p> : null}
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {materials.map((name) => (
              <li key={name} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 py-1 pr-1 pl-3 text-xs">
                {name}
                {count(name) ? <span className="text-muted-foreground">· {count(name)}</span> : null}
                {owner ? (
                  <button
                    type="button"
                    className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Remove ${name}`}
                    disabled={save.isPending}
                    onClick={() => save.mutate(materials.filter((row) => row !== name))}
                  >
                    <X className="size-3" />
                  </button>
                ) : (
                  <span className="w-1" />
                )}
              </li>
            ))}
          </ul>
          {owner ? (
            <form
              className="mt-4 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                add();
              }}
            >
              <Input value={draft} maxLength={60} placeholder="Add a material, e.g. Lava zirconia" onChange={(event) => setDraft(event.target.value)} />
              <Button type="submit" variant="outline" disabled={save.isPending}>
                Add
              </Button>
            </form>
          ) : null}
          {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
          {owner && missing.length ? (
            <div className="mt-4">
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">Common materials</p>
              <div className="flex flex-wrap gap-1.5">
                {missing.map((name) => (
                  <button
                    key={name}
                    type="button"
                    disabled={save.isPending}
                    onClick={() => save.mutate([...materials, name])}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary"
                  >
                    <Plus className="size-3" /> {name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </Panel>
  );
}

function RateModal({ rate, materials, onClose, onDone }: { rate: DentalRate | null; materials: string[]; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState(rate?.name ?? "");
  const [material, setMaterial] = useState(rate?.material ?? "");
  const [unit, setUnit] = useState<DentalRate["unit"]>(rate?.unit ?? "tooth");
  const [price, setPrice] = useState(rate ? String(rate.rate) : "");
  const [active, setActive] = useState(rate?.active ?? true);
  const [warranty, setWarranty] = useState(rate?.warrantyMonths ? String(rate.warrantyMonths) : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    if (name.trim().length < 2) return setError("Enter the work's name.");
    setBusy(true);
    setError("");
    try {
      await saveLabRate(rate?.id ?? null, { name: name.trim(), material: material.trim() || null, unit, rate: Number(price) || 0, active, warrantyMonths: Number(warranty) || null });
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
      title={rate ? "Edit work" : "Add work"}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-destructive">{error}</p>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Work">
          <Input value={name} maxLength={80} placeholder="Zirconia crown" onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Material (optional)">
          <select className="h-11 rounded-xl border border-border bg-card px-3 text-sm" value={material} onChange={(event) => setMaterial(event.target.value)}>
            <option value="">No material</option>
            {[...new Set([...materials, ...(material && !materials.includes(material) ? [material] : [])])].map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Price (₹)">
          <Input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value.replace(/[^\d.]/g, ""))} />
        </Field>
        <Field label="Per">
          <select className="h-11 rounded-xl border border-border bg-card px-3 text-sm" value={unit} onChange={(event) => setUnit(event.target.value as DentalRate["unit"])}>
            <option value="tooth">Tooth / unit</option>
            <option value="arch">Arch</option>
            <option value="set">Set</option>
            <option value="piece">Piece</option>
          </select>
        </Field>
        <Field label="Warranty" hint="From delivery. A cracked or failed piece in this time is replaced free.">
          <select className="h-11 rounded-xl border border-border bg-card px-3 text-sm" value={warranty} onChange={(event) => setWarranty(event.target.value)}>
            <option value="">No warranty</option>
            {[3, 6, 12, 24, 36, 60, 84, 120, ...(warranty && ![3, 6, 12, 24, 36, 60, 84, 120].includes(Number(warranty)) ? [Number(warranty)] : [])].map((months) => (
              <option key={months} value={months}>
                {warrantyWords(months)}
              </option>
            ))}
          </select>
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


