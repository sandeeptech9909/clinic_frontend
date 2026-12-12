"use client";

import { challanPdf, labDeliveriesQuery, type Deliveries } from "@/api/dental-lab/dental-lab.api";
import { Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { EmptyNote, Segmented } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { PackageCheck, Printer, Truck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatDay } from "./case-parts";
import { DeliverModal, DispatchModal, type TripItem } from "./dispatch-parts";

type Trip = Deliveries["onTheWay"][number];
type Holding = Deliveries["toSend"][number];

/**
 * The delivery desk. "On the way": each trip (challan) out with a clinic, to mark delivered when it
 * arrives. "To send": what the lab still holds, per clinic and most urgent first, so one trip takes
 * everything ready for that clinic.
 */
export function LabDeliveriesScreen() {
  const query = useQuery(labDeliveriesQuery);
  const [tab, setTab] = useState<"send" | "way">("send");
  const [sending, setSending] = useState<{ group: Holding; picked: string[] } | null>(null);
  const [delivering, setDelivering] = useState<Trip | null>(null);
  const [message, setMessage] = useState("");
  const data = query.data;

  return (
    <Page>
      <PageHeader title="Deliveries" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          label="Deliveries"
          value={tab}
          onChange={setTab}
          options={[
            { value: "send", label: "To send", count: data?.toSend.reduce((sum, group) => sum + group.items.length, 0) },
            { value: "way", label: "On the way", count: data?.onTheWay.length },
          ]}
        />
        {message ? (
          <p className="text-sm text-muted-foreground" role="status">
            {message}
          </p>
        ) : null}
      </div>

      {query.isPending ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      ) : tab === "send" ? (
        data?.toSend.length ? (
          <div className="grid items-start gap-3 lg:grid-cols-2">
            {data.toSend.map((group) => (
              <ClinicHolding key={group.clientId} group={group} onSend={(picked) => setSending({ group, picked })} />
            ))}
          </div>
        ) : (
          <Panel>
            <EmptyNote icon={PackageCheck} title="Nothing waiting to go" hint="Work the lab is making shows here, per clinic, ready to send in one trip." />
          </Panel>
        )
      ) : data?.onTheWay.length ? (
        <div className="grid items-start gap-3 lg:grid-cols-2">
          {data.onTheWay.map((trip) => (
            <TripCard key={trip.dispatchId ?? trip.items[0]!.id} trip={trip} onDeliver={() => setDelivering(trip)} />
          ))}
        </div>
      ) : (
        <Panel>
          <EmptyNote icon={Truck} title="Nothing on the way" hint="Trips you send show here until you mark them delivered." />
        </Panel>
      )}

      {sending ? <DispatchModal clientName={sending.group.clientName} items={sending.group.items as TripItem[]} preselected={sending.picked} onClose={() => setSending(null)} /> : null}
      {delivering ? <DeliverModal clientName={delivering.clientName} items={delivering.items as TripItem[]} onClose={() => setDelivering(null)} onDone={setMessage} /> : null}
    </Page>
  );
}

/** One clinic's work still at the lab: tick what is ready, send it in one trip. */
function ClinicHolding({ group, onSend }: { group: Holding; onSend: (picked: string[]) => void }) {
  // Everything for the clinic is ticked: one tap sends it all; untick what is not ready.
  const [picked, setPicked] = useState<string[]>(() => group.items.map((item) => item.id));
  const toggle = (ids: string[], on: boolean) => setPicked(on ? [...new Set([...picked, ...ids])] : picked.filter((id) => !ids.includes(id)));
  const orders = new Map<string, Holding["items"]>();
  for (const item of group.items) orders.set(item.groupId, [...(orders.get(item.groupId) ?? []), item]);
  const pressing = group.items.filter((item) => item.urgent || item.overdue).length;
  return (
    <section className="flex flex-col rounded-xl border border-border bg-card">
      <header className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
        <div className="min-w-0">
          <Link href={`/dental-lab/clinics/${group.clientId}`} className="block truncate text-sm font-semibold hover:underline">
            {group.clientName}
          </Link>
          <p className="text-xs text-muted-foreground">
            {orders.size} order{orders.size === 1 ? "" : "s"} · {group.items.length} item{group.items.length === 1 ? "" : "s"} at the lab
            {pressing ? <span className="font-semibold text-destructive"> · {pressing} urgent or past due</span> : null}
          </p>
        </div>
        <Button size="sm" disabled={!picked.length} onClick={() => onSend(picked)}>
          <Truck className="size-4" /> {picked.length === group.items.length ? "Send all" : `Send ${picked.length}`}
        </Button>
      </header>
      <ul className="flex max-h-80 flex-col divide-y divide-border/60 overflow-y-auto">
        {[...orders.entries()].map(([groupId, items]) => {
          const ids = items.map((item) => item.id);
          const all = ids.every((id) => picked.includes(id));
          return (
            <li key={groupId} className="px-4 py-2.5">
              <label className="flex items-center gap-3 text-sm">
                <input type="checkbox" checked={all} onChange={(event) => toggle(ids, event.target.checked)} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold tabular-nums">{groupId}</span>
                  <span className="text-muted-foreground"> · ref {items[0]!.patientName}</span>
                </span>
                {items[0]!.dueDate ? <span className={cn("text-xs", items.some((item) => item.overdue) ? "font-semibold text-destructive" : "text-muted-foreground")}>Due {formatDay(items[0]!.dueDate)}</span> : null}
              </label>
              <ul className="mt-1 flex flex-col gap-1 pl-7">
                {items.map((item) => (
                  <li key={item.id}>
                    <label className="flex items-start gap-2 text-xs">
                      {items.length > 1 ? <input type="checkbox" className="mt-0.5" checked={picked.includes(item.id)} onChange={(event) => toggle([item.id], event.target.checked)} /> : null}
                      <Link href={`/dental-lab/cases/${item.id}`} className="min-w-0 flex-1 hover:underline">
                        {items.length > 1 ? <span className="font-medium tabular-nums">{item.orderId} · </span> : null}
                        {item.workName}
                        {item.teeth.length ? ` · ${item.teeth.join(", ")}` : ""}
                      </Link>
                      <span className={cn("shrink-0 text-muted-foreground", item.urgent && "font-semibold text-destructive")}>{item.urgent ? "Urgent" : item.statusLabel}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** One trip out with a clinic: what is in it, how it went, the challan, and "delivered". */
function TripCard({ trip, onDeliver }: { trip: Trip; onDeliver: () => void }) {
  const orders = [...new Set(trip.items.map((item) => item.groupId))];
  return (
    <section className="flex flex-col rounded-xl border border-border bg-card">
      <header className="flex items-start justify-between gap-2 border-b border-border/60 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">
            {trip.challanId ?? "Sent"} · {trip.clientName}
          </p>
          <p className="text-xs text-muted-foreground">
            {[trip.modeLabel, trip.carrier, trip.trackingNo ? `#${trip.trackingNo}` : null, trip.handedTo].filter(Boolean).join(" · ")} · since {formatDay(trip.at)}
          </p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          {trip.dispatchId ? (
            <Button size="sm" variant="outline" aria-label="Print challan" onClick={() => void challanPdf(trip.dispatchId!, false)}>
              <Printer className="size-4" />
            </Button>
          ) : null}
          <Button size="sm" onClick={onDeliver}>
            <PackageCheck className="size-4" /> Delivered
          </Button>
        </div>
      </header>
      <ul className="flex flex-col divide-y divide-border/60 px-4">
        {orders.map((groupId) => {
          const items = trip.items.filter((item) => item.groupId === groupId);
          return (
            <li key={groupId} className="py-2 text-sm">
              <span className="font-semibold tabular-nums">{groupId}</span>
              <span className="text-muted-foreground"> · ref {items[0]!.patientName}</span>
              <span className="block text-xs text-muted-foreground">{items.map((item) => [items.length > 1 ? item.orderId : null, item.workName].filter(Boolean).join(" ")).join(" · ")}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
