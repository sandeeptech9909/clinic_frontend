"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { addLabCase, labCasesQuery, labClientsQuery, labOverviewQuery, labRatesQuery, type CaseInput } from "@/api/dental-lab/dental-lab.api";
import { Page, PageHeader } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote, Segmented, StatCard } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ClipboardList, Inbox, Plus, ReceiptIndianRupee, Smile } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CaseForm, caseBody, emptyCase, formatDay, inr, StatusPill } from "./case-parts";
import { LabPlanBanner } from "./lab-plan-banner";

type View = "open" | "late" | "delivered" | "all";

/** The dental lab's home: new orders from clinics, work on the bench, and what is due. */
export function LabCasesScreen() {
  const session = useQuery(sessionQuery);
  const owner = session.data?.role === "owner";
  const queryClient = useQueryClient();
  const overview = useQuery(labOverviewQuery);
  const cases = useQuery(labCasesQuery());
  const [view, setView] = useState<View>("open");
  const [search, setSearch] = useState("");
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const rows = useMemo(() => {
    const all = cases.data?.cases ?? [];
    const q = search.trim().toLowerCase();
    return all
      .filter((row) =>
        view === "all" ? true : view === "open" ? !["delivered", "cancelled"].includes(row.status) : view === "late" ? !["delivered", "cancelled"].includes(row.status) && Boolean(row.dueDate) && row.dueDate! <= today : row.status === "delivered",
      )
      .filter((row) => !q || [row.patientName, row.clientName ?? "", row.workName, String(row.caseNo)].some((value) => value.toLowerCase().includes(q)));
  }, [cases.data?.cases, search, view, today]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
  const data = overview.data;

  return (
    <Page>
      <PageHeader
        title="Cases"
        action={
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" /> New case
          </Button>
        }
      />

      <LabPlanBanner />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Inbox} label="Delivered this month" value={data?.deliveredThisMonth ?? "…"} tone="good" />
        <StatCard icon={ClipboardList} label="On the bench" value={data?.openCases ?? "…"} hint="All open cases" />
        <StatCard icon={CalendarClock} label="Due today or late" value={data?.dueToday ?? "…"} tone={data?.dueToday ? "bad" : "default"} />
        {owner ? (
          <StatCard icon={ReceiptIndianRupee} label="Clinics owe you" value={data ? inr(data.outstanding) : "…"} hint={data?.readyToBill ? `${data.readyToBill} delivered cases to bill` : "Sent invoices, unpaid"} />
        ) : (
          <StatCard icon={Smile} label="Clinics" value={data?.clients ?? "…"} />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<View>
          value={view}
          onChange={setView}
          label="Cases"
          options={[
            { value: "open", label: "On the bench" },
            { value: "late", label: "Due or late", count: data?.dueToday },
            { value: "delivered", label: "Delivered" },
            { value: "all", label: "All" },
          ]}
        />
        <Input className="max-w-xs" placeholder="Search patient, clinic, case no." value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>

      {cases.isPending ? (
        <Skeleton className="h-48 rounded-2xl" />
      ) : rows.length === 0 ? (
        <section className="rounded-2xl border border-border/60 bg-card shadow-card">
          <EmptyNote icon={ClipboardList} title="No cases here" hint="Add a case when work reaches you from a clinic." />
        </section>
      ) : (
        <section className="overflow-x-auto rounded-2xl border border-border/60 bg-card shadow-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Case</th>
                <th className="px-2 py-2.5 font-semibold">Clinic</th>
                <th className="px-2 py-2.5 font-semibold">Patient</th>
                <th className="px-2 py-2.5 font-semibold">Work</th>
                <th className="px-2 py-2.5 font-semibold">Teeth</th>
                <th className="px-2 py-2.5 font-semibold">Needed by</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="cursor-pointer border-b border-border/40 last:border-0 hover:bg-muted/40" onClick={() => router.push(`/dental-lab/cases/${row.id}`)}>
                  <td className="px-4 py-2.5 font-semibold tabular-nums">
                    #{row.caseNo}
                    {row.urgent ? <span className="ml-1 text-[10px] font-bold text-destructive">URGENT</span> : null}
                    {row.remakeOf ? (
                      <span className="ml-1 text-[10px] font-bold text-amber-600" title={`Of #${row.remakeOf.caseNo}: ${row.remakeOf.reason}`}>
                        {row.remakeOf.type === "warranty" ? "WARRANTY" : row.remakeOf.type === "exchange" ? "EXCHANGE" : "REMAKE"}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-2 py-2.5">{row.clientName}</td>
                  <td className="px-2 py-2.5">{row.patientName}</td>
                  <td className="px-2 py-2.5">
                    {row.workName}
                    <span className="text-muted-foreground"> × {row.units}</span>
                  </td>
                  <td className="px-2 py-2.5 text-xs tabular-nums">{row.teeth.join(", ") || "-"}</td>
                  <td className="px-2 py-2.5 text-xs">{formatDay(row.dueDate)}</td>
                  <td className="px-4 py-2.5">
                    <StatusPill status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {adding ? (
        <AddCaseModal
          onClose={() => setAdding(false)}
          onDone={(id) => {
            void refresh();
            router.push(`/dental-lab/cases/${id}`);
          }}
        />
      ) : null}
    </Page>
  );
}

function AddCaseModal({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const clients = useQuery(labClientsQuery);
  const rates = useQuery(labRatesQuery);
  const [clientId, setClientId] = useState("");
  const [form, setForm] = useState<CaseInput>(emptyCase);
  const [error, setError] = useState("");
  const add = useMutation({
    mutationFn: () => addLabCase({ ...caseBody(form), clientId }),
    // Opens the new case, so its slip can be printed straight away.
    onSuccess: (row) => {
      onClose();
      onDone(row.id);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not add the case."),
  });
  const activeClients = (clients.data?.clients ?? []).filter((row) => row.active);
  const submit = () => {
    if (!clientId) return setError("Pick the clinic.");
    if (form.patientName.trim().length < 2) return setError("Enter the patient's name.");
    if (!form.rateId && !form.workName?.trim()) return setError("Pick or type the work.");
    setError("");
    add.mutate();
  };
  return (
    <Modal
      open
      size="lg"
      title="New case"
      description="A case a clinic sent you: by hand, courier or phone."
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-destructive">{error}</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={add.isPending}>
              {add.isPending ? "Adding…" : "Add case"}
            </Button>
          </div>
        </div>
      }
    >
      <CaseForm
        value={form}
        onChange={setForm}
        rates={(rates.data?.rates ?? []).filter((row) => row.active)}
        head={
          <Field label="Clinic" hint={activeClients.length ? undefined : <Link href="/dental-lab/clinics" className="text-primary underline">Add your clinics first</Link>}>
            <select className="h-11 rounded-xl border border-border bg-card px-3 text-sm" value={clientId} onChange={(event) => setClientId(event.target.value)}>
              <option value="">Pick a clinic</option>
              {activeClients.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          </Field>
        }
      />
    </Modal>
  );
}
