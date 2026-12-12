"use client";

import { ApiError } from "@/api/client";
import { caseSlipPdf, labCaseQuery, labRatesQuery, remakeLabCase, setCaseStatus, STATUS_LABEL, type CaseStatus, type DentalCase, type RemakeInput, type RemakeType } from "@/api/dental-lab/dental-lab.api";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote, Segmented } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Download, Printer, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CaseDetail, formatDay, inr, StatusPill, warrantyWords } from "./case-parts";
import { DetailHeader } from "./detail-header";

const ACTION_WORD: Partial<Record<CaseStatus, string>> = {
  received: "Mark received",
  in_progress: "Start work",
  trial: "Ready for trial",
  dispatched: "Dispatch",
  delivered: "Mark delivered",
  rework: "Rework",
  cancelled: "Cancel case",
};

const REMAKE_FROM: CaseStatus[] = ["trial", "dispatched", "delivered", "rework"];

/** One case on its own page: the facts, files and timeline, the next step, the slip, and remake / warranty / exchange. */
export function LabCaseScreen({ caseId }: { caseId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const row = useQuery(labCaseQuery(caseId));
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [remaking, setRemaking] = useState(false);
  const move = useMutation({
    mutationFn: (next: CaseStatus) => setCaseStatus(caseId, next, note.trim() || null),
    onSuccess: (updated) => {
      queryClient.setQueryData(labCaseQuery(caseId).queryKey, updated);
      setNote("");
      setMessage(updated.notified === "whatsapp" ? "Saved. The clinic was told on WhatsApp." : updated.notified === "email" ? "Saved. The clinic was told by email." : "Saved.");
      void queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
    },
    onError: (reason) => setMessage(reason instanceof ApiError ? reason.message : "Could not update the case."),
  });
  const slip = (download: boolean) => caseSlipPdf(caseId, download).catch((reason) => setMessage(reason instanceof ApiError ? reason.message : "Could not open the slip."));
  const data = row.data;

  if (row.isError) {
    return (
      <Page>
        <DetailHeader back={{ href: "/dental-lab/cases", label: "Cases" }} title="Case" />
        <Panel>
          <EmptyNote icon={ClipboardList} title="Case not found" hint="It may have been removed, or the link is wrong." />
        </Panel>
      </Page>
    );
  }

  return (
    <Page>
      <DetailHeader
        back={{ href: "/dental-lab/cases", label: "Cases" }}
        title={data ? `Case #${data.caseNo} · ${data.patientName}` : "Case"}
        badge={data ? <StatusPill status={data.status} /> : null}
        facts={data ? `${data.clientName ?? ""} · ${data.workName}${data.units > 1 ? ` × ${data.units}` : ""} · entered ${formatDay(data.createdAt)}` : undefined}
        action={
          data ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => void slip(true)}>
                <Download className="size-4" /> Download slip
              </Button>
              <Button variant="outline" onClick={() => void slip(false)}>
                <Printer className="size-4" /> Print slip
              </Button>
              {REMAKE_FROM.includes(data.status) ? (
                <Button onClick={() => setRemaking(true)}>
                  <RotateCcw className="size-4" /> Remake / warranty / exchange
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />

      {!data ? (
        <Skeleton className="h-72 rounded-2xl" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Panel>
            <CaseDetail row={data} onChanged={() => void row.refetch()} />
          </Panel>
          <div className="flex flex-col gap-4">
            <Panel>
              <p className="text-sm font-semibold">Next step</p>
              {data.nextSteps.length ? (
                <div className="mt-3 flex flex-col gap-2">
                  <Input placeholder="Note for the clinic (optional), e.g. courier no." value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    {data.nextSteps.map((next) => (
                      <Button key={next} size="sm" variant={next === "cancelled" || next === "rework" ? "outline" : "default"} disabled={move.isPending} onClick={() => move.mutate(next)}>
                        {ACTION_WORD[next] ?? STATUS_LABEL[next]}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Nothing more to do on this case.</p>
              )}
              {message ? (
                <p className="mt-2 text-xs text-muted-foreground" role="status">
                  {message}
                </p>
              ) : null}
            </Panel>
            <Panel>
              <p className="text-sm font-semibold">Linked</p>
              <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                <li>
                  <Link className="text-primary hover:underline" href={`/dental-lab/clinics/${data.clientId}`}>
                    {data.clientName ?? "Clinic"}
                  </Link>
                  <span className="text-muted-foreground"> · all its cases and bills</span>
                </li>
                {data.invoiceId ? (
                  <li>
                    <Link className="text-primary hover:underline" href={`/dental-lab/invoices/${data.invoiceId}`}>
                      Invoice{data.invoiceNo ? ` ${data.invoiceNo}` : ""}
                    </Link>
                  </li>
                ) : (
                  <li className="text-muted-foreground">Not billed yet</li>
                )}
                {data.remakeOf ? (
                  <li>
                    <Link className="text-primary hover:underline" href={`/dental-lab/cases/${data.remakeOf.caseId}`}>
                      First case #{data.remakeOf.caseNo}
                    </Link>
                  </li>
                ) : null}
              </ul>
            </Panel>
          </div>
        </div>
      )}

      {remaking && data ? (
        <RemakeModal
          row={data}
          onClose={() => setRemaking(false)}
          onDone={(id) => {
            void queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
            router.push(`/dental-lab/cases/${id}`);
          }}
        />
      ) : null}
    </Page>
  );
}

const REMAKE_REASONS = ["Shade mismatch", "Loose / poor fit", "Open margin", "High bite", "Open contact", "Broken / chipped", "Shape or size", "New impression"];
const WARRANTY_REASONS = ["Cracked / fractured", "Porcelain chipped", "Debonded / came off", "Discoloured", "Framework failure"];
const EXCHANGE_REASONS = ["Patient wants other material", "Doctor changed the plan", "Wrong work ordered", "Better aesthetics"];

/**
 * The work came back. Remake: make it again (whose fault decides the charge). Warranty: replaced
 * free while the work's warranty runs. Exchange: taken back for different work from the price list.
 */
function RemakeModal({ row, onClose, onDone }: { row: DentalCase; onClose: () => void; onDone: (id: string) => void }) {
  const rates = useQuery(labRatesQuery);
  const warranty = row.warranty;
  const canWarranty = Boolean(warranty?.active);
  const [type, setType] = useState<RemakeType>(canWarranty ? "warranty" : "remake");
  const [form, setForm] = useState<RemakeInput>({ reason: "", fault: "lab", urgent: true, dueDate: null, notes: "" });
  const [rateId, setRateId] = useState(row.rateId ?? "");
  const [charge, setCharge] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const chargeable = type === "warranty" ? false : (charge ?? (type === "exchange" ? true : form.fault !== "lab"));
  const reasons = type === "warranty" ? WARRANTY_REASONS : type === "exchange" ? EXCHANGE_REASONS : REMAKE_REASONS;
  const save = useMutation({
    mutationFn: () =>
      remakeLabCase(row.id, {
        ...form,
        type,
        reason: form.reason.trim(),
        notes: form.notes?.trim() || null,
        chargeable,
        rateId: type === "exchange" ? rateId || null : null,
      }),
    onSuccess: (created) => {
      onClose();
      onDone(created.id);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not start it."),
  });
  const submit = () => {
    if (form.reason.trim().length < 2) return setError("Pick or type the reason.");
    if (type === "warranty" && !canWarranty) return setError("This work is not under warranty.");
    setError("");
    save.mutate();
  };
  const warrantyLine = !row.warrantyMonths
    ? "This work has no warranty on your price list."
    : !warranty?.until
      ? `${warrantyWords(row.warrantyMonths)} warranty, starting when it is delivered.`
      : warranty.active
        ? `Under warranty till ${formatDay(warranty.until)} (delivered ${formatDay(row.deliveredAt)}).`
        : `Warranty ended on ${formatDay(warranty.until)}.`;
  return (
    <Modal
      open
      title={`Case #${row.caseNo} came back`}
      description="A new case is made, linked to this one, and the clinic is told."
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-destructive">{error}</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={save.isPending}>
              <RotateCcw className="size-4" /> {save.isPending ? "Starting…" : type === "warranty" ? "Replace under warranty" : type === "exchange" ? "Start exchange" : "Start remake"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Segmented<RemakeType>
          value={type}
          onChange={(next) => {
            setType(next);
            setForm({ ...form, reason: "" });
            setCharge(null);
          }}
          label="What happened"
          options={[
            { value: "remake", label: "Remake" },
            { value: "warranty", label: "Warranty" },
            { value: "exchange", label: "Return / exchange" },
          ]}
        />
        <p className={`rounded-xl p-3 text-sm ${warranty?.active ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300" : "bg-muted/40 text-muted-foreground"}`}>
          {warrantyLine}
          {type === "warranty" && !canWarranty ? " Use Remake instead, and charge it if you like." : ""}
        </p>
        <Field label={type === "exchange" ? "Why is it being returned?" : type === "warranty" ? "What failed?" : "Why is it being remade?"}>
          <div className="flex flex-wrap gap-1.5">
            {reasons.map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => setForm({ ...form, reason })}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${form.reason === reason ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted/50"}`}
              >
                {reason}
              </button>
            ))}
          </div>
          <Input className="mt-2" placeholder="Or type the reason" maxLength={120} value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} />
        </Field>
        {type === "exchange" ? (
          <Field label="Exchange for" hint="The new case takes this work's name, material, rate and warranty.">
            <select className="h-11 rounded-xl border border-border bg-card px-3 text-sm" value={rateId} onChange={(event) => setRateId(event.target.value)}>
              <option value={row.rateId ?? ""}>Same work: {row.workName}</option>
              {(rates.data?.rates ?? [])
                .filter((rate) => rate.active && rate.id !== row.rateId)
                .map((rate) => (
                  <option key={rate.id} value={rate.id}>
                    {rate.name} · {inr(rate.rate)}
                    {rate.warrantyMonths ? ` · ${warrantyWords(rate.warrantyMonths)} warranty` : ""}
                  </option>
                ))}
            </select>
          </Field>
        ) : null}
        {type === "remake" ? (
          <Field label="Whose fault?">
            <Segmented<RemakeInput["fault"]>
              value={form.fault}
              onChange={(fault) => setForm({ ...form, fault })}
              label="Whose fault"
              options={[
                { value: "lab", label: "Lab" },
                { value: "clinic", label: "Clinic" },
                { value: "other", label: "Other" },
              ]}
            />
          </Field>
        ) : null}
        {type === "warranty" ? (
          <p className="text-sm text-muted-foreground">Warranty replacements are free: the new case goes on the invoice at ₹0.</p>
        ) : (
          <label className="flex items-start gap-3 rounded-xl border border-border/60 bg-muted/20 p-3">
            <input type="checkbox" className="mt-1 size-4 accent-primary" checked={chargeable} onChange={(event) => setCharge(event.target.checked)} />
            <span>
              <span className="block text-sm font-medium">Charge the clinic for the new work</span>
              <span className="block text-xs text-muted-foreground">
                Off: it goes on the invoice at ₹0 as &ldquo;no charge&rdquo;. {type === "remake" ? "Off by default when it was the lab's mistake." : "On by default for an exchange."}
              </span>
            </span>
          </label>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Needed by">
            <Input type="date" value={form.dueDate ?? ""} onChange={(event) => setForm({ ...form, dueDate: event.target.value || null })} />
          </Field>
          <label className="flex items-center gap-2 self-end pb-3 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={form.urgent ?? true} onChange={(event) => setForm({ ...form, urgent: event.target.checked })} /> Urgent
          </label>
        </div>
        <Field label="Notes for the bench (optional)" hint="Leave empty to keep the first case's notes.">
          <Input maxLength={600} value={form.notes ?? ""} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
