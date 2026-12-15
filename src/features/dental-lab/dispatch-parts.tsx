"use client";

import { ApiError } from "@/api/client";
import { challanPdf, deliverItems, dispatchItems, type DispatchMode } from "@/api/dental-lab/dental-lab.api";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/panel-kit";
import { cn } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, Printer } from "lucide-react";
import { useState } from "react";

/** An item a trip can carry: what the pickers show. */
export type TripItem = { id: string; orderId: string; groupId?: string | null; workName: string; patientName?: string; teeth?: number[]; statusLabel?: string; urgent?: boolean; overdue?: boolean };

const MODES: Array<{ value: DispatchMode; label: string }> = [
  { value: "own", label: "Lab delivery" },
  { value: "courier", label: "Courier" },
  { value: "pickup", label: "Clinic picks up" },
];

type LastTrip = { mode: DispatchMode; carrier: string; handedTo: string };
const LAST_TRIP_KEY = "dental-lab-last-trip";

function readLastTrip(): LastTrip {
  try {
    const saved = JSON.parse(window.localStorage.getItem(LAST_TRIP_KEY) ?? "null") as Partial<LastTrip> | null;
    if (saved && (saved.mode === "own" || saved.mode === "courier" || saved.mode === "pickup")) return { mode: saved.mode, carrier: saved.carrier ?? "", handedTo: saved.handedTo ?? "" };
  } catch {
    // Nothing saved, or private mode.
  }
  return { mode: "own", carrier: "", handedTo: "" };
}

function saveLastTrip(trip: LastTrip) {
  try {
    window.localStorage.setItem(LAST_TRIP_KEY, JSON.stringify(trip));
  } catch {
    // Private mode: start fresh next time.
  }
}

const told = (notified: string) => (notified === "whatsapp" ? "The clinic was told on WhatsApp." : notified === "email" ? "The clinic was told by email." : "");

/** Items grouped under their order, each with a tick: tick an order to take all its items. */
function ItemPicker({ items, picked, onChange }: { items: TripItem[]; picked: string[]; onChange: (ids: string[]) => void }) {
  const groups = new Map<string, TripItem[]>();
  for (const item of items) {
    const key = item.groupId ?? item.orderId;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return (
    <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
      {[...groups.entries()].map(([groupId, rows]) => {
        const ids = rows.map((row) => row.id);
        const all = ids.every((id) => picked.includes(id));
        return (
          <li key={groupId} className="overflow-hidden rounded-xl border border-border/70">
            {rows.length > 1 ? (
              <label className="flex items-center gap-3 bg-muted/50 px-3 py-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={all}
                  ref={(box) => {
                    if (box) box.indeterminate = !all && ids.some((id) => picked.includes(id));
                  }}
                  onChange={(event) => onChange(event.target.checked ? [...new Set([...picked, ...ids])] : picked.filter((id) => !ids.includes(id)))}
                />
                <span className="min-w-0 flex-1 truncate">
                  Order {groupId}
                  <span className="font-normal text-muted-foreground">
                    {rows[0]!.patientName ? ` · ref ${rows[0]!.patientName}` : ""} · {rows.length} items
                  </span>
                </span>
              </label>
            ) : null}
            {rows.map((row) => (
              <label key={row.id} className={cn("flex items-start gap-3 px-3 py-2 text-sm hover:bg-muted/40", rows.length > 1 && "border-t border-border/60 pl-8")}>
                <input type="checkbox" className="mt-1" checked={picked.includes(row.id)} onChange={(event) => onChange(event.target.checked ? [...picked, row.id] : picked.filter((id) => id !== row.id))} />
                <span className="min-w-0 flex-1">
                  <span className="font-medium tabular-nums">{row.orderId}</span> · {row.workName}
                  {rows.length === 1 && row.patientName ? <span className="text-muted-foreground"> · ref {row.patientName}</span> : null}
                  <span className="block text-xs text-muted-foreground">
                    {[row.teeth?.length ? `Teeth ${row.teeth.join(", ")}` : null, row.statusLabel].filter(Boolean).join(" · ")}
                    {row.urgent ? <span className="ml-1.5 font-semibold text-destructive">Urgent</span> : null}
                    {row.overdue ? <span className="ml-1.5 font-semibold text-amber-600">Past due</span> : null}
                  </span>
                </span>
              </label>
            ))}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Send work to a clinic: pick the items (an order's items come ticked together), say how it goes,
 * and get one challan for the trip. The clinic is told once for the whole trip.
 */
export function DispatchModal({ clientName, items, preselected, onClose }: { clientName: string; items: TripItem[]; preselected?: string[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<string[]>(preselected ?? items.map((item) => item.id));
  // The lab mostly sends the same way with the same person: start from the last trip.
  const [last] = useState(readLastTrip);
  const [mode, setMode] = useState<DispatchMode>(last.mode);
  const [carrier, setCarrier] = useState(last.carrier);
  const [trackingNo, setTrackingNo] = useState("");
  const [qualityChecked,check]=useState(false);
  const [handedTo, setHandedTo] = useState(last.mode === "pickup" ? "" : last.handedTo);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const send = useMutation({
    mutationFn: () => dispatchItems({ qualityChecked,caseIds: picked, mode, carrier: carrier.trim() || null, trackingNo: trackingNo.trim() || null, handedTo: handedTo.trim() || null, note: note.trim() || null }),
    onSuccess: () => {
      saveLastTrip({ mode, carrier: carrier.trim(), handedTo: mode === "pickup" ? last.handedTo : handedTo.trim() });
      void queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not send. Try again."),
  });
  const done = send.data;

  if (done) {
    return (
      <Modal open title={done.status === "delivered" ? "Handed over" : "On the way"} onClose={onClose} footer={<div className="flex justify-end"><Button onClick={onClose}>Done</Button></div>}>
        <div className="flex flex-col items-center gap-2 py-2 text-center">
          <CheckCircle2 className="size-9 text-primary" />
          <p className="text-base font-semibold">
            Challan {done.challanId} · {done.count} item{done.count === 1 ? "" : "s"}
          </p>
          <p className="text-sm text-muted-foreground">
            {done.status === "delivered" ? "Marked delivered; the warranty starts today." : "Mark it delivered when it reaches the clinic."} {told(done.notified)}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button variant="outline" onClick={() => void challanPdf(done.dispatchId, false)}>
              <Printer className="size-4" /> Print challan
            </Button>
            <Button variant="outline" onClick={() => void challanPdf(done.dispatchId, true)}>
              <Download className="size-4" /> Download
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      title={`Send to ${clientName}`}
      description="Everything ticked goes in this trip, on one challan. The clinic gets one message."
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-destructive">{error}</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={!qualityChecked || send.isPending || picked.length === 0}
              onClick={() => {
                if (mode==="pickup"&&!handedTo.trim())return setError("Enter who collected the items.");
                if (mode === "courier" && !carrier.trim()) return setError("Write the courier's name.");
                setError("");
                send.mutate();
              }}
            >
              {send.isPending ? "Sending…" : mode === "pickup" ? `Hand over ${picked.length}` : `Send ${picked.length} item${picked.length === 1 ? "" : "s"}`}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <ItemPicker items={items} picked={picked} onChange={setPicked} />
        <Segmented label="How it goes" value={mode} options={MODES} onChange={setMode} />
        {mode === "courier" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Courier">
              <Input value={carrier} maxLength={60} placeholder="e.g. DTDC" onChange={(event) => setCarrier(event.target.value)} />
            </Field>
            <Field label="Tracking no.">
              <Input value={trackingNo} maxLength={60} onChange={(event) => setTrackingNo(event.target.value)} />
            </Field>
          </div>
        ) : (
          <Field label={mode === "pickup" ? "Collected by" : "Delivery person"} hint={mode === "pickup" ? "Who came from the clinic. The work is marked delivered now." : "Printed on the challan."}>
            <Input value={handedTo} maxLength={60} placeholder={mode === "pickup" ? "e.g. Ramesh (clinic staff)" : "e.g. Suresh"} onChange={(event) => setHandedTo(event.target.value)} />
          </Field>
        )}
        <label className="flex items-start gap-2 text-sm font-medium"><input className="mt-1" type="checkbox" checked={qualityChecked} onChange={e=>check(e.target.checked)}/>I checked the selected items and approve them for dispatch.</label>
        <Field label="Note for the clinic (optional)">
          <Input value={note} maxLength={300} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/** The trip reached the clinic: tick what arrived and who took it. */
export function DeliverModal({ clientName, items, onClose, onDone }: { clientName: string; items: TripItem[]; onClose: () => void; onDone?: (message: string) => void }) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<string[]>(items.map((item) => item.id));
  const [receivedBy, setReceivedBy] = useState("");
  const [error, setError] = useState("");
  const deliver = useMutation({
    mutationFn: () => deliverItems({ caseIds: picked, receivedBy: receivedBy.trim() || null }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["dental-lab"] });
      onDone?.(`${result.count} delivered. ${told(result.notified)}`.trim());
      onClose();
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not save. Try again."),
  });
  return (
    <Modal
      open
      title={`Delivered to ${clientName}`}
      description="The warranty of each item starts today. The clinic gets one message with every item's warranty."
      onClose={onClose}
      footer={
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-destructive">{error}</p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={deliver.isPending || picked.length === 0 || !receivedBy.trim()} onClick={() => deliver.mutate()}>
              {deliver.isPending ? "Saving…" : `Mark ${picked.length} delivered`}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <ItemPicker items={items} picked={picked} onChange={setPicked} />
        <Field label="Received by" hint="Who took it at the clinic.">
          <Input value={receivedBy} maxLength={60} placeholder="e.g. Reception, Dr. Patel" onChange={(event) => setReceivedBy(event.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
