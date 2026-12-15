"use client";

import {sessionQuery} from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { caseSlipPdf, challanPdf, editLabCase, labCaseQuery, labRatesQuery, remakeLabCase, setCaseStatus, STATUS_LABEL, type CaseInput, type CaseStatus, type DentalCase, type RemakeInput, type RemakeType } from "@/api/dental-lab/dental-lab.api";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote, Segmented } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Download, Pencil, Printer, RotateCcw, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CaseDetail, CaseForm, caseBody, formatDay, inr, StatusPill, WARRANTY_TONE, warrantyState, warrantyWords } from "./case-parts";
import { cn } from "@/lib/utils";
import { DetailHeader } from "./detail-header";
import { DeliverModal, DispatchModal, type TripItem } from "./dispatch-parts";

const ACTION_WORD: Partial<Record<CaseStatus, string>> = {
  received: "Mark received",
  in_progress: "Start work",
  trial: "Ready for trial",
  dispatched: "Dispatch",
  delivered: "Mark delivered",
  rework: "Rework",
  cancelled: "Cancel order",
};

const REMAKE_FROM: CaseStatus[] = ["trial", "dispatched", "delivered", "rework"];

/** One case on its own page: the facts, files and timeline, the next step, the slip, and remake / warranty / exchange. */
export function LabCaseScreen({ caseId }: { caseId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const row = useQuery(labCaseQuery(caseId));
  const reception=useQuery(sessionQuery).data?.dentalRole==="reception";
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [remaking, setRemaking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [trip, setTrip] = useState<"send" | "deliver" | null>(null);
  const move = useMutation({
    mutationFn: (next: CaseStatus) => setCaseStatus(caseId, next, note.trim() || null),
    onSuccess: (updated) => {
      queryClient.setQueryData(labCaseQuery(caseId).queryKey, updated);
      setNote("");
      setMessage(updated.notified === "whatsapp" ? "Saved. The clinic was told on WhatsApp." : updated.notified === "email" ? "Saved. The clinic was told by email." : "Saved.");
      void queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
    },
    onError: (reason) => setMessage(reason instanceof ApiError ? reason.message : "Could not update the order."),
  });
  const slip = (download: boolean) => caseSlipPdf(caseId, download).catch((reason) => setMessage(reason instanceof ApiError ? reason.message : "Could not open the slip."));
  const data = row.data;

  if (row.isError) {
    return (
      <Page>
        <DetailHeader back={{ href: "/dental-lab/cases", label: "Orders" }} title="Order" />
        <Panel>
          <EmptyNote icon={ClipboardList} title="Order not found" hint="It may have been removed, or the link is wrong." />
        </Panel>
      </Page>
    );
  }

  return (
    <Page>
      <DetailHeader
        back={{ href: "/dental-lab/cases", label: "Orders" }}
        title={data ? `${data.orderId ?? `Case #${data.caseNo}`} · ${data.clientName}` : "Order"}
        badge={data ? <StatusPill status={data.status} /> : null}
        facts={data ? `${data.clientName ?? ""} · ${data.workName}${data.units > 1 ? ` × ${data.units}` : ""} · entered ${formatDay(data.createdAt)}` : undefined}
        action={
          data ? (
            <div className="flex flex-wrap gap-2">
              {!data.invoiceId && data.status !== "cancelled" ? (
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <Pencil className="size-4" /> Edit details
                </Button>
              ) : null}
              <Button variant="outline" onClick={() => void slip(true)}>
                <Download className="size-4" /> Download slip
              </Button>
              <Button variant="outline" onClick={() => void slip(false)}>
                <Printer className="size-4" /> Print slip
              </Button>
              {!reception&&REMAKE_FROM.includes(data.status) ? (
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
              <p className="text-sm font-semibold">{data.status === "placed" ? "Check this order" : "Next step"}</p>
              {data.status === "placed" ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  The clinic sent this from its QR link. Check the item, teeth and shade, then accept it. Reject it with a reason if something is wrong.
                  {data.items && data.items.length > 1 ? ` Accept or reject moves all ${data.items.length} items of order ${data.groupId} together.` : ""}
                </p>
              ) : null}
              <Link href={"/dental-lab/work?item="+data.id} className="mt-2 inline-block font-semibold text-primary">Production, pickup & QC →</Link>
              {data.nextSteps.length ? (
                <div className="mt-3 flex flex-col gap-2">
                  <Input placeholder="Note for the clinic (optional), e.g. courier no." value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    {data.nextSteps.filter(n=>!reception||!["dispatched","delivered","rework"].includes(n)).filter(next=>!data.work || !["trial","in_progress"].includes(next)&& (next!=="dispatched"||data.work.stage==="ready"&&!data.work.paused)).map((next) => (
                      <Button
                        key={next}
                        size="sm"
                        variant={next === "cancelled" || next === "rework" ? "outline" : "default"}
                        disabled={move.isPending}
                        onClick={() => {
                          if (data.status === "placed" && next === "cancelled" && !note.trim()) return setMessage("Write why you are rejecting it in the note; the clinic is told.");
                          // Sending and delivering go by trip: the order's other items can go along, on one challan.
                          if (next === "dispatched") return setTrip("send");
                          if (next === "delivered") return setTrip("deliver");
                          move.mutate(next);
                        }}
                      >
                        {data.status === "placed" ? (next === "received" ? "Accept order" : next === "cancelled" ? "Reject order" : ACTION_WORD[next]) : (ACTION_WORD[next] ?? STATUS_LABEL[next])}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Nothing more to do on this order.</p>
              )}
              {data.dispatch ? (
                <div className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-xs">
                  <p className="font-semibold">
                    {data.dispatch.mode === "pickup" ? "Collected" : "Sent"} {formatDay(data.dispatch.at)}
                    {data.challanId ? ` · challan ${data.challanId}` : ""}
                  </p>
                  <p className="text-muted-foreground">
                    {[{ own: "Lab delivery", courier: "Courier", pickup: "Clinic picked up" }[data.dispatch.mode], data.dispatch.carrier, data.dispatch.trackingNo ? `#${data.dispatch.trackingNo}` : null, data.dispatch.handedTo].filter(Boolean).join(" · ")}
                    {data.receivedBy ? ` · received by ${data.receivedBy}` : ""}
                  </p>
                  <button type="button" className="mt-1 font-semibold text-primary hover:underline" onClick={() => void challanPdf(data.dispatch!.id, false)}>
                    Print challan
                  </button>
                </div>
              ) : null}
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
                  <span className="text-muted-foreground"> · all its orders and bills</span>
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
              </ul>
            </Panel>
            {data.items && data.items.length > 1 ? <OrderItemsPanel data={data} /> : null}
            <WarrantyPanel data={data} />
          </div>
        </div>
      )}

      {editing && data ? (
        <EditCaseModal
          row={data}
          onClose={() => setEditing(false)}
          onSaved={(updated) => {
            queryClient.setQueryData(labCaseQuery(caseId).queryKey, updated);
            void queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
            setEditing(false);
            setMessage("Details saved.");
          }}
        />
      ) : null}
      {data && trip === "send" ? (
        <DispatchModal
          clientName={data.clientName ?? "the clinic"}
          items={tripItems(data, ["received", "in_progress", "trial", "rework"])}
          onClose={() => {
            setTrip(null);
            void row.refetch();
          }}
        />
      ) : null}
      {data && trip === "deliver" ? (
        <DeliverModal
          clientName={data.clientName ?? "the clinic"}
          items={tripItems(data, ["dispatched"])}
          onDone={setMessage}
          onClose={() => {
            setTrip(null);
            void row.refetch();
          }}
        />
      ) : null}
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
const EXCHANGE_REASONS = ["Patient wants other material", "Doctor changed the plan", "Wrong item ordered", "Better aesthetics"];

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
    if (type === "warranty" && !canWarranty) return setError("This order is not under warranty.");
    setError("");
    save.mutate();
  };
  const state = warrantyState(row);
  const warrantyLine = warranty?.until ? `${state.text}. ${state.detail}${type === "warranty" && warranty.active ? ` The replacement is covered till ${formatDay(warranty.until)} too, not a new warranty.` : ""}` : state.detail;
  return (
    <Modal
      open
      title={`${row.orderId ?? `Case #${row.caseNo}`} came back`}
      description={`${[row.workName, row.material].filter(Boolean).join(" · ")} for ${row.clientName ?? "the clinic"} (ref ${row.patientName}). A new order is made, linked to this one, and the clinic is told.`}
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
          <Field label="Exchange for" hint="The new order takes this item's name, material, rate and warranty.">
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
          <p className="text-sm text-muted-foreground">Warranty replacements are free: the new order goes on the invoice at ₹0.</p>
        ) : (
          <label className="flex items-start gap-3 rounded-xl border border-border/60 bg-muted/20 p-3">
            <input type="checkbox" className="mt-1 size-4 accent-primary" checked={chargeable} onChange={(event) => setCharge(event.target.checked)} />
            <span>
              <span className="block text-sm font-medium">Charge the clinic for the new order</span>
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
        <Field label="Notes for the bench (optional)" hint="Leave empty to keep the first order's notes.">
          <Input maxLength={600} value={form.notes ?? ""} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}

/** Fix a case's details (a typo, or what a clinic's order got wrong) until it is billed. */
function EditCaseModal({ row, onClose, onSaved }: { row: DentalCase; onClose: () => void; onSaved: (updated: DentalCase) => void }) {
  const rates = useQuery(labRatesQuery);
  const [form, setForm] = useState<CaseInput>(() => ({
    patientName: row.patientName,
    patientAge: row.patientAge ?? null,
    patientGender: row.patientGender ?? null,
    doctorName: row.doctorName ?? "",
    rateId: row.rateId ?? null,
    workName: row.workName,
    material: row.material ?? null,
    teeth: row.teeth,
    shade: row.shade ?? "",
    // Units that only followed the teeth keep following them while the teeth are changed.
    units: row.units === Math.max(1, row.teeth.length) ? null : row.units,
    dueDate: row.dueDate ?? null,
    urgent: row.urgent,
    notes: row.notes ?? "",
  }));
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => editLabCase(row.id, caseBody(form)),
    onSuccess: onSaved,
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not save the order."),
  });
  // The case's own work stays pickable even if it left the price list since.
  const rateList = (rates.data?.rates ?? []).filter((rate) => rate.active || rate.id === row.rateId);
  return (
    <Modal
      open
      size="lg"
      title={`Edit ${row.orderId ?? `case #${row.caseNo}`}`}
      description="Fix the details. The timeline keeps a line of what changed."
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-destructive">{error}</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={save.isPending}
              onClick={() => {
                if (form.patientName.trim().length < 2) return setError("Enter the patient ref: the name the clinic uses for this order.");
                if (!form.rateId && !form.workName?.trim()) return setError("Pick or type the work.");
                setError("");
                if((row.items?.length??0)>1 && form.patientName.trim()!==row.patientName && !window.confirm("Update this patient reference on all items in the order?"))return;
                save.mutate();
              }}
            >
              {save.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      }
    >
      <CaseForm value={form} onChange={setForm} rates={rateList} />
    </Modal>
  );
}

const CLAIM_WORD: Record<RemakeType, string> = { remake: "Remake", warranty: "Warranty replacement", exchange: "Exchange" };

/**
 * The warranty, end to end: days left and the last day, the order this one replaced,
 * and every remake / warranty / exchange made for this work, each linked with its status.
 */
function WarrantyPanel({ data }: { data: DentalCase }) {
  const state = warrantyState(data);
  const warranty = data.warranty;
  const total = warranty?.until && data.deliveredAt ? Math.max(1, Math.round((Date.parse(`${warranty.until}T00:00:00Z`) - Date.parse(data.deliveredAt.slice(0, 10) + "T00:00:00Z")) / 86_400_000)) : null;
  const used = total !== null && warranty?.daysLeft !== null && warranty?.daysLeft !== undefined ? Math.min(1, Math.max(0, 1 - warranty.daysLeft / total)) : null;
  const claims = data.claims ?? [];
  return (
    <Panel>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <ShieldCheck className="size-4 text-primary" /> Warranty &amp; claims
      </p>
      <p className={cn("mt-2 text-lg font-semibold", WARRANTY_TONE[state.tone])}>{state.text}</p>
      <p className="text-xs text-muted-foreground">{state.detail}</p>
      {used !== null ? (
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted" role="img" aria-label={`${Math.round(used * 100)}% of the warranty used`}>
          <span className={cn("block h-full rounded-full", state.tone === "ended" ? "bg-destructive" : state.tone === "warn" ? "bg-amber-500" : "bg-emerald-600")} style={{ width: `${used * 100}%` }} />
        </div>
      ) : null}
      {data.remakeOf ? (
        <p className="mt-3 text-sm">
          {CLAIM_WORD[data.remakeOf.type ?? "remake"]} of{" "}
          <Link className="font-semibold text-primary hover:underline" href={`/dental-lab/cases/${data.remakeOf.caseId}`}>
            {data.firstOrderId ?? `#${data.remakeOf.caseNo}`}
          </Link>
          <span className="text-muted-foreground"> · {data.remakeOf.reason}</span>
        </p>
      ) : null}
      <div className="mt-3 border-t border-border/60 pt-3">
        <p className="text-xs font-semibold text-muted-foreground">Claims on this order ({claims.length})</p>
        {claims.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">None. If it comes back, use Remake / warranty below the status.</p>
        ) : (
          <ul className="mt-1.5 flex flex-col divide-y divide-border/60">
            {claims.map((claim) => (
              <li key={claim.id} className="py-2 text-sm">
                <span className="flex items-center justify-between gap-2">
                  <Link className="font-semibold text-primary hover:underline" href={`/dental-lab/cases/${claim.id}`}>
                    {claim.orderId}
                  </Link>
                  <StatusPill status={claim.status as CaseStatus} />
                </span>
                <span className="block text-xs text-muted-foreground">
                  {CLAIM_WORD[claim.type]} · {formatDay(claim.createdAt.slice(0, 10))} · {claim.reason} · {claim.chargeable ? "charged" : "free"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}

/** A bigger order's items, this one marked: each with its own status and warranty, one tap away. */
function OrderItemsPanel({ data }: { data: DentalCase }) {
  const items = data.items ?? [];
  return (
    <Panel>
      <p className="text-sm font-semibold">
        Order {data.groupId} · {items.length} items
      </p>
      <ul className="mt-2 flex flex-col divide-y divide-border/60">
        {items.map((item) => {
          const state = warrantyState({ warranty: item.warranty ? { months: item.warranty.months ?? null, until: item.warranty.until, active: item.warranty.active, daysLeft: item.warranty.daysLeft ?? null, carried: false } : undefined, warrantyMonths: item.warranty?.months ?? null });
          const here = item.id === data.id;
          return (
            <li key={item.id}>
              <Link href={`/dental-lab/cases/${item.id}`} className={cn("-mx-2 flex items-start justify-between gap-3 rounded-lg px-2 py-2 hover:bg-muted/50", here && "bg-primary/5")}>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold tabular-nums">
                    {item.orderId}
                    {here ? <span className="ml-1.5 text-[10px] font-bold text-primary">THIS ITEM</span> : null}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[item.workName, item.material].filter(Boolean).join(" · ")}
                    {item.teeth?.length ? ` · ${item.teeth.join(", ")}` : ""}
                  </span>
                  <span className={cn("block text-[11px]", WARRANTY_TONE[state.tone])}>{state.text}</span>
                </span>
                <StatusPill status={item.status as CaseStatus} />
              </Link>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** This item, and the order's other items in the same state, for a trip: they can go (or arrive) together. */
function tripItems(data: DentalCase, statuses: CaseStatus[]): TripItem[] {
  const siblings = (data.items ?? []).filter((item) => item.id !== data.id && statuses.includes(item.status as CaseStatus));
  return [
    { id: data.id, orderId: data.orderId ?? `#${data.caseNo}`, groupId: data.groupId, workName: data.workName, patientName: data.patientName, teeth: data.teeth, statusLabel: STATUS_LABEL[data.status] },
    ...siblings.map((item) => ({ id: item.id, orderId: item.orderId, groupId: data.groupId, workName: item.workName, patientName: data.patientName, teeth: item.teeth, statusLabel: item.statusLabel })),
  ];
}
