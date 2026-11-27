"use client";

import { Input, labelClass } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import {
  addLabTest,
  labSettingsQuery,
  labTestsQuery,
  SAMPLE_TYPES,
  saveLabSettings,
  updateLabTest,
  type LabTest,
  type LabTestInput,
} from "@/api/lab/lab.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bike, Home, Package, Pencil, Plus, TestTube } from "lucide-react";
import { useState, type FormEvent } from "react";

const SAMPLE_LABEL: Record<string, string> = { blood: "Blood", urine: "Urine", stool: "Stool", swab: "Swab", other: "Mixed" };
const EMPTY: LabTestInput = { name: "", price: 0, sampleType: "blood", fastingHours: 0, reportTime: "Same day", homeCollection: true };

type Editing = { kind: "test" | "package"; test: LabTest | null } | null;

/**
 * The lab's menu: single tests, and packages (health checkups) that bundle tests at a lower price.
 * Patients see both on the booking page, packages first, with what each package saves.
 */
export function LabTestsScreen() {
  const tests = useQuery(labTestsQuery);
  const session = useQuery(sessionQuery);
  const [editing, setEditing] = useState<Editing>(null);
  const list = tests.data ?? [];
  const singles = list.filter((row) => row.includes.length === 0);
  const packages = list.filter((row) => row.includes.length > 0);
  const byId = new Map(list.map((row) => [row.id, row]));
  const homeAllowed = session.data?.clinic?.allowHomeCollection === true;
  const isOwner = session.data?.role === "owner";

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Patients choose from these when they book. Prices show on the booking page and in the WhatsApp confirmation.
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="gap-1.5" disabled={singles.length < 2} title={singles.length < 2 ? "Add at least 2 tests first" : undefined} onClick={() => setEditing({ kind: "package", test: null })}>
            <Package className="size-4" /> Add package
          </Button>
          <Button size="sm" className="gap-1.5" onClick={() => setEditing({ kind: "test", test: null })}>
            <Plus className="size-4" /> Add test
          </Button>
        </div>
      </div>

      {homeAllowed && isOwner ? <HomeChargeCard /> : null}

      {editing ? (
        <TestForm key={`${editing.kind}-${editing.test?.id ?? "new"}`} kind={editing.kind} test={editing.test} singles={singles} onDone={() => setEditing(null)} />
      ) : null}

      {tests.isPending ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <TestTube className="size-8 text-primary" />
          <p className="mt-3 text-sm font-semibold">Add your first test</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">For example CBC, Fasting sugar or Thyroid profile, with the price, sample type and when the report is ready.</p>
        </div>
      ) : (
        <>
          {packages.length ? (
            <section className="grid gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <Package className="size-4 text-primary" /> Packages
              </h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {packages.map((pack) => {
                  const inside = pack.includes.map((id) => byId.get(id)).filter((row): row is LabTest => Boolean(row));
                  const separate = inside.reduce((sum, row) => sum + row.price, 0);
                  return (
                    <li key={pack.id} className={cn("rounded-2xl border border-border bg-card p-4", !pack.active && "opacity-50")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold">
                            {pack.name}
                            {!pack.active ? <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px]">Hidden</span> : null}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{inside.map((row) => row.name).join(", ")}</p>
                        </div>
                        <button type="button" aria-label={`Edit ${pack.name}`} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-muted" onClick={() => setEditing({ kind: "package", test: pack })}>
                          <Pencil className="size-3.5" />
                        </button>
                      </div>
                      <p className="mt-2 flex flex-wrap items-baseline gap-2 text-sm">
                        <span className="text-lg font-bold">₹{pack.price.toLocaleString("en-IN")}</span>
                        {separate > pack.price ? (
                          <>
                            <span className="text-xs text-muted-foreground line-through">₹{separate.toLocaleString("en-IN")}</span>
                            <span className="rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">Saves ₹{(separate - pack.price).toLocaleString("en-IN")}</span>
                          </>
                        ) : null}
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {inside.length} tests · {pack.fastingHours ? `fast ${pack.fastingHours} h` : "no fasting"} · {pack.reportTime}
                        {pack.homeCollection ? " · home collection" : " · at the lab only"}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          <section className="grid gap-2">
            {packages.length ? <h2 className="text-sm font-bold">Tests</h2> : null}
            <div className="overflow-x-auto rounded-2xl border border-border bg-card">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-4 py-2.5 font-semibold">Test</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Price</th>
                    <th className="px-3 py-2.5 font-semibold">Sample</th>
                    <th className="px-3 py-2.5 font-semibold">Fasting</th>
                    <th className="px-3 py-2.5 font-semibold">Report</th>
                    <th className="px-3 py-2.5 font-semibold">Home</th>
                    <th className="px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {singles.map((test) => (
                    <tr key={test.id} className={cn(!test.active && "opacity-50")}>
                      <td className="px-4 py-2.5 font-medium">
                        {test.name}
                        {!test.active ? <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px]">Hidden</span> : null}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">₹{test.price.toLocaleString("en-IN")}</td>
                      <td className="px-3 py-2.5">{SAMPLE_LABEL[test.sampleType]}</td>
                      <td className="px-3 py-2.5">{test.fastingHours ? `${test.fastingHours} h` : "No"}</td>
                      <td className="px-3 py-2.5 text-muted-foreground">{test.reportTime}</td>
                      <td className="px-3 py-2.5">{test.homeCollection ? <Home className="size-4 text-primary" aria-label="Home collection" /> : "—"}</td>
                      <td className="px-3 py-2.5 text-right">
                        <button type="button" aria-label={`Edit ${test.name}`} className="grid size-8 place-items-center rounded-lg hover:bg-muted" onClick={() => setEditing({ kind: "test", test })}>
                          <Pencil className="size-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </Page>
  );
}

/** The owner sets what home collection costs, and the booking amount above which it is free. */
function HomeChargeCard() {
  const queryClient = useQueryClient();
  const settings = useQuery(labSettingsQuery);
  const [charge, setCharge] = useState<string | null>(null);
  const [freeAbove, setFreeAbove] = useState<string | null>(null);
  const [blockUntilPaid, setBlockUntilPaid] = useState<boolean | null>(null);
  const shownCharge = charge ?? String(settings.data?.homeCharge || "");
  const shownFree = freeAbove ?? String(settings.data?.freeAbove ?? "");
  const shownBlock = blockUntilPaid ?? settings.data?.blockReportUntilPaid ?? false;
  const save = useMutation({
    mutationFn: () =>
      saveLabSettings({
        homeCharge: Number(shownCharge || 0),
        freeAbove: shownFree ? Number(shownFree) : null,
        blockReportUntilPaid: shownBlock,
      }),
    onSuccess: async (next) => {
      toast.success(
        next.homeCharge
          ? `Home collection is ₹${next.homeCharge}${next.freeAbove ? `, free from ₹${next.freeAbove.toLocaleString("en-IN")}` : ""}.`
          : "Home collection is free.",
      );
      setCharge(null);
      setFreeAbove(null);
      setBlockUntilPaid(null);
      await queryClient.invalidateQueries({ queryKey: labSettingsQuery.queryKey });
    },
    onError: (error) => toast.error(error),
  });
  if (!settings.data) return null;
  const changed = charge !== null || freeAbove !== null || blockUntilPaid !== null;
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card px-4 py-3"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <div className="flex min-w-48 flex-1 items-start gap-2">
        <Bike className="mt-0.5 size-4 shrink-0 text-primary" />
        <div>
          <p className="text-sm font-semibold">Home collection charge</p>
          <p className="text-[11px] text-muted-foreground">Added to home bookings and shown before the patient books. Leave empty for free.</p>
        </div>
      </div>
      <label className={cn(labelClass, "w-28 text-xs")}>
        Charge (₹)
        <Input  inputMode="numeric" value={shownCharge} onChange={(event) => setCharge(event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="0" />
      </label>
      <label className={cn(labelClass, "w-36 text-xs")}>
        Free from (₹)
        <Input  inputMode="numeric" value={shownFree} onChange={(event) => setFreeAbove(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="e.g. 1000" disabled={!Number(shownCharge)} />
      </label>
      <label className="flex w-full items-start gap-2 text-xs sm:w-auto sm:min-w-56">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={shownBlock}
          onChange={(event) => setBlockUntilPaid(event.target.checked)}
        />
        <span>
          <span className="font-semibold text-foreground">Pay before report download</span>
          <span className="mt-0.5 block text-[11px] text-muted-foreground">
            WhatsApp still gets the link; the PDF opens only after Paid.
          </span>
        </span>
      </label>
      <Button type="submit" size="sm" loading={save.isPending} disabled={!changed}>
        Save
      </Button>
    </form>
  );
}

function TestForm({ kind, test, singles, onDone }: { kind: "test" | "package"; test: LabTest | null; singles: LabTest[]; onDone: () => void }) {
  const queryClient = useQueryClient();
  const isPackage = kind === "package";
  const [form, setForm] = useState<LabTestInput>(test ? { ...test } : { ...EMPTY, includes: isPackage ? [] : undefined });
  const [search, setSearch] = useState("");
  const session = useQuery(sessionQuery);
  const homeAllowed = session.data?.clinic?.allowHomeCollection === true;
  const set = (patch: Partial<LabTestInput>) => setForm((current) => ({ ...current, ...patch }));
  const picked = new Set(form.includes ?? []);
  const inside = singles.filter((row) => picked.has(row.id));
  const separate = inside.reduce((sum, row) => sum + row.price, 0);
  const save = useMutation({
    mutationFn: () => (test ? updateLabTest(test.id, form) : addLabTest(form)),
    onSuccess: async () => {
      toast.success(isPackage ? (test ? "Package updated" : "Package added") : test ? "Test updated" : "Test added");
      await queryClient.invalidateQueries({ queryKey: labTestsQuery.queryKey });
      onDone();
    },
    onError: (error) => toast.error(error),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (form.name.trim().length < 2) return void toast.error(isPackage ? "Enter the package name." : "Enter the test name.");
    if (isPackage && inside.length < 2) return void toast.error("Choose at least 2 tests for the package.");
    save.mutate();
  };
  const toggle = (id: string) => set({ includes: picked.has(id) ? [...picked].filter((value) => value !== id) : [...picked, id] });
  const q = search.trim().toLowerCase();

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-primary/30 bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3">
      <label className={cn(labelClass, "sm:col-span-2 lg:col-span-1")}>
        {isPackage ? "Package name" : "Test name"}
        <Input  value={form.name} onChange={(event) => set({ name: event.target.value })} placeholder={isPackage ? "Full body checkup" : "CBC (Complete blood count)"} autoFocus />
      </label>
      <label className={labelClass}>
        {isPackage ? "Package price (₹)" : "Price (₹)"}
        <Input  inputMode="numeric" value={form.price || ""} onChange={(event) => set({ price: Number(event.target.value.replace(/\D/g, "")) || 0 })} placeholder={isPackage ? "999" : "300"} />
      </label>
      {isPackage ? (
        <div className="flex flex-col justify-end text-xs">
          {inside.length ? (
            <p>
              {inside.length} tests · separately ₹{separate.toLocaleString("en-IN")}
              {separate > form.price && form.price > 0 ? <span className="ml-1 font-semibold text-success">· saves ₹{(separate - form.price).toLocaleString("en-IN")}</span> : null}
              {form.price > separate ? <span className="ml-1 font-semibold text-warning">· costs more than booking them one by one</span> : null}
            </p>
          ) : (
            <p className="text-muted-foreground">Choose the tests inside below.</p>
          )}
        </div>
      ) : (
        <label className={labelClass}>
          Sample
          <Select value={form.sampleType} onChange={(event) => set({ sampleType: event.target.value as LabTestInput["sampleType"] })}>
            {SAMPLE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type === "other" ? "Other" : SAMPLE_LABEL[type]}
              </option>
            ))}
          </Select>
        </label>
      )}
      {!isPackage ? (
        <label className={labelClass}>
          Fasting (hours, 0 if none)
          <Input  inputMode="numeric" value={form.fastingHours} onChange={(event) => set({ fastingHours: Math.min(16, Number(event.target.value.replace(/\D/g, "")) || 0) })} />
        </label>
      ) : null}
      <label className={labelClass}>
        Report ready
        <Input  value={form.reportTime} onChange={(event) => set({ reportTime: event.target.value })} placeholder="Same day 6 pm" maxLength={40} />
      </label>
      <div className="flex flex-col justify-end gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={form.homeCollection} onChange={(event) => set({ homeCollection: event.target.checked })} />
          Can be collected at home
        </label>
        {isPackage ? <p className="text-[11px] text-muted-foreground">Only if every test inside can be. Fasting is the longest fast inside.</p> : null}
        {!homeAllowed ? <p className="text-[11px] text-muted-foreground">Patients can pick home collection once you are on Pro.</p> : null}
        {test ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={form.active !== false} onChange={(event) => set({ active: event.target.checked })} />
            Show on the booking page
          </label>
        ) : null}
      </div>

      {isPackage ? (
        <fieldset className="grid gap-2 sm:col-span-2 lg:col-span-3">
          <legend className="mb-1 text-sm font-medium">Tests in this package</legend>
          <SearchInput className="flex-none" value={search} onChange={setSearch} placeholder="Search tests" />
          <div className="grid max-h-64 gap-1 overflow-y-auto rounded-xl border border-border p-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {singles
              .filter((row) => !q || row.name.toLowerCase().includes(q))
              .map((row) => (
                <label key={row.id} className={cn("flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm", picked.has(row.id) ? "bg-primary/10" : "hover:bg-muted")}>
                  <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={picked.has(row.id)} onChange={() => toggle(row.id)} />
                  <span className="min-w-0 flex-1 truncate">{row.name}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">₹{row.price.toLocaleString("en-IN")}</span>
                </label>
              ))}
          </div>
        </fieldset>
      ) : null}

      <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
        <Button type="button" variant="outline" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={save.isPending}>
          {isPackage ? (test ? "Save package" : "Add package") : test ? "Save test" : "Add test"}
        </Button>
      </div>
    </form>
  );
}
