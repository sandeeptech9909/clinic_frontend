"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { addLabTest, labTestsQuery, SAMPLE_TYPES, updateLabTest, type LabTest, type LabTestInput } from "@/api/lab/lab.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Home, Pencil, Plus, TestTube } from "lucide-react";
import { useState, type FormEvent } from "react";

const SAMPLE_LABEL: Record<string, string> = { blood: "Blood", urine: "Urine", stool: "Stool", swab: "Swab", other: "Other" };
const EMPTY: LabTestInput = { name: "", price: 0, sampleType: "blood", fastingHours: 0, reportTime: "Same day", homeCollection: true };

/** The lab's test menu: what patients see on the booking page, with price and how to prepare. */
export function LabTestsScreen() {
  const tests = useQuery(labTestsQuery);
  const [editing, setEditing] = useState<LabTest | "new" | null>(null);
  const list = tests.data ?? [];

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Patients choose from these tests when they book. Prices show on the booking page and in the WhatsApp confirmation.</p>
        <Button size="sm" className="gap-1.5" onClick={() => setEditing("new")}>
          <Plus className="size-4" /> Add test
        </Button>
      </div>

      {editing ? <TestForm key={editing === "new" ? "new" : editing.id} test={editing === "new" ? null : editing} onDone={() => setEditing(null)} /> : null}

      {tests.isPending ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : list.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <TestTube className="size-8 text-primary" />
          <p className="mt-3 text-sm font-semibold">Add your first test</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">For example CBC, Fasting sugar or Thyroid profile, with the price, sample type and when the report is ready.</p>
        </div>
      ) : (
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
              {list.map((test) => (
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
                    <button type="button" aria-label={`Edit ${test.name}`} className="grid size-8 place-items-center rounded-lg hover:bg-muted" onClick={() => setEditing(test)}>
                      <Pencil className="size-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Page>
  );
}

function TestForm({ test, onDone }: { test: LabTest | null; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<LabTestInput>(test ? { ...test } : EMPTY);
  const session = useQuery(sessionQuery);
  const homeAllowed = session.data?.clinic?.allowHomeCollection === true;
  const set = (patch: Partial<LabTestInput>) => setForm((current) => ({ ...current, ...patch }));
  const save = useMutation({
    mutationFn: () => (test ? updateLabTest(test.id, form) : addLabTest(form)),
    onSuccess: async () => {
      toast.success(test ? "Test updated" : "Test added");
      await queryClient.invalidateQueries({ queryKey: labTestsQuery.queryKey });
      onDone();
    },
    onError: (error) => toast.error(error),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (form.name.trim().length < 2) return void toast.error("Enter the test name.");
    save.mutate();
  };

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-primary/30 bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3">
      <label className="label sm:col-span-2 lg:col-span-1">
        Test name
        <input className="field" value={form.name} onChange={(event) => set({ name: event.target.value })} placeholder="CBC (Complete blood count)" autoFocus />
      </label>
      <label className="label">
        Price (₹)
        <input className="field" inputMode="numeric" value={form.price || ""} onChange={(event) => set({ price: Number(event.target.value.replace(/\D/g, "")) || 0 })} placeholder="300" />
      </label>
      <label className="label">
        Sample
        <Select value={form.sampleType} onChange={(event) => set({ sampleType: event.target.value as LabTestInput["sampleType"] })}>
          {SAMPLE_TYPES.map((type) => (
            <option key={type} value={type}>
              {SAMPLE_LABEL[type]}
            </option>
          ))}
        </Select>
      </label>
      <label className="label">
        Fasting (hours, 0 if none)
        <input className="field" inputMode="numeric" value={form.fastingHours} onChange={(event) => set({ fastingHours: Math.min(16, Number(event.target.value.replace(/\D/g, "")) || 0) })} />
      </label>
      <label className="label">
        Report ready
        <input className="field" value={form.reportTime} onChange={(event) => set({ reportTime: event.target.value })} placeholder="Same day 6 pm" maxLength={40} />
      </label>
      <div className="flex flex-col justify-end gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={form.homeCollection} onChange={(event) => set({ homeCollection: event.target.checked })} />
          Can be collected at home
        </label>
        {!homeAllowed ? <p className="text-[11px] text-muted-foreground">Patients can pick home collection once you are on Pro.</p> : null}
        {test ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={form.active !== false} onChange={(event) => set({ active: event.target.checked })} />
            Show on the booking page
          </label>
        ) : null}
      </div>
      <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
        <Button type="button" variant="outline" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={save.isPending}>
          {test ? "Save test" : "Add test"}
        </Button>
      </div>
    </form>
  );
}
