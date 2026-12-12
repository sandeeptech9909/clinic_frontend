"use client";

import { challanPdf, labDeliveriesQuery, type Deliveries } from "@/api/dental-lab/dental-lab.api";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyNote } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { PackageCheck, Printer, Search, Truck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatDay } from "./case-parts";
import { DeliverModal, DispatchModal, type TripItem } from "./dispatch-parts";

type Trip = Deliveries["onTheWay"][number];
type Holding = Deliveries["toSend"][number];
type View = "send" | "way";

/**
 * The delivery desk. "To send": work still at the lab, per clinic. "On the way": trips out until
 * marked delivered. Same list format as Orders / Clinics.
 */
export function LabDeliveriesScreen() {
  const query = useQuery(labDeliveriesQuery);
  const [view, setView] = useState<View>("send");
  const [search, setSearch] = useState("");
  const [sending, setSending] = useState<{ group: Holding; picked: string[] } | null>(null);
  const [delivering, setDelivering] = useState<Trip | null>(null);
  const [message, setMessage] = useState("");
  const data = query.data;

  const toSendCount = data?.toSend.reduce((sum, group) => sum + group.items.length, 0) ?? 0;
  const onWayCount = data?.onTheWay.length ?? 0;

  const sendRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.toSend ?? []).filter(
      (group) =>
        !q ||
        [group.clientName, ...group.items.flatMap((item) => [item.orderId, item.patientName, item.workName, item.groupId])].some((value) =>
          value.toLowerCase().includes(q),
        ),
    );
  }, [data?.toSend, search]);

  const wayRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.onTheWay ?? []).filter(
      (trip) =>
        !q ||
        [trip.clientName, trip.challanId ?? "", trip.carrier ?? "", trip.trackingNo ?? "", trip.handedTo ?? "", ...trip.items.flatMap((item) => [item.orderId, item.patientName, item.workName])].some(
          (value) => value.toLowerCase().includes(q),
        ),
    );
  }, [data?.onTheWay, search]);

  const rowsEmpty = view === "send" ? sendRows.length === 0 : wayRows.length === 0;

  return (
    <Page className="min-h-0 gap-0 p-0">
      <h1 className="sr-only">Deliveries</h1>

      <Panel className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-card">
        <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-9 rounded-lg pl-9 sm:h-9"
              placeholder="Search clinic, order, patient ref…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search deliveries"
            />
          </div>
          <select
            className="h-9 w-[8.5rem] shrink-0 rounded-lg border border-border bg-card px-1.5 text-xs font-medium sm:h-9 sm:w-auto sm:max-w-[200px] sm:px-2.5 sm:text-sm"
            value={view}
            onChange={(event) => setView(event.target.value as View)}
            aria-label="Show deliveries"
          >
            <option value="send">To send{toSendCount ? ` (${toSendCount})` : ""}</option>
            <option value="way">On the way{onWayCount ? ` (${onWayCount})` : ""}</option>
          </select>
        </div>

        {message ? (
          <p className="shrink-0 text-sm text-muted-foreground" role="status">
            {message}
          </p>
        ) : null}

        {query.isPending ? (
          <Skeleton className="min-h-0 flex-1 rounded-lg" />
        ) : rowsEmpty ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border">
            <EmptyNote
              icon={view === "send" ? PackageCheck : Truck}
              title={view === "send" ? (data?.toSend.length ? "Nothing here" : "Nothing waiting to go") : data?.onTheWay.length ? "Nothing here" : "Nothing on the way"}
              hint={
                view === "send"
                  ? data?.toSend.length
                    ? "Try another spelling."
                    : "Work the lab is making shows here, per clinic, ready to send in one trip."
                  : data?.onTheWay.length
                    ? "Try another spelling."
                    : "Trips you send show here until you mark them delivered."
              }
            />
          </div>
        ) : view === "send" ? (
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border [-webkit-overflow-scrolling:touch]">
            <table className="w-full min-w-[480px] border-separate border-spacing-0 text-sm md:min-w-[720px]">
              <thead className="sticky top-0 z-10 bg-muted text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="w-10 border-b border-border px-2 py-2 sm:w-12 sm:px-3">No.</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Clinic</th>
                  <th className="hidden border-b border-border px-3 py-2 sm:table-cell">Orders</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Items</th>
                  <th className="hidden border-b border-border px-3 py-2 md:table-cell">Needed by</th>
                  <th className="sticky right-0 z-20 border-b border-border bg-muted px-2 py-2 text-right sm:px-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {sendRows.map((group, index) => {
                  const orderCount = new Set(group.items.map((item) => item.groupId)).size;
                  const pressing = group.items.filter((item) => item.urgent || item.overdue);
                  const nextDue = group.items.map((item) => item.dueDate).filter(Boolean).sort()[0] ?? null;
                  const overdue = group.items.some((item) => item.overdue);
                  return (
                    <tr key={group.clientId} className="group hover:bg-muted/50">
                      <td className="border-b border-border px-2 py-2 tabular-nums text-muted-foreground sm:px-3">{index + 1}</td>
                      <td className="border-b border-border px-2 py-2 sm:px-3">
                        <Link href={`/dental-lab/clinics/${group.clientId}`} className="font-semibold hover:underline">
                          {group.clientName}
                        </Link>
                        <span className="mt-0.5 block text-xs text-muted-foreground sm:hidden">
                          {orderCount} order{orderCount === 1 ? "" : "s"}
                          {pressing.length ? ` · ${pressing.length} urgent` : ""}
                        </span>
                      </td>
                      <td className="hidden border-b border-border px-3 py-2 tabular-nums sm:table-cell">{orderCount}</td>
                      <td className="border-b border-border px-2 py-2 sm:px-3">
                        <span className="font-medium tabular-nums">{group.items.length}</span>
                        {pressing.length ? <span className="ml-1.5 text-xs font-semibold text-destructive">{pressing.length} urgent</span> : null}
                        <span className="mt-0.5 block max-w-[220px] truncate text-xs text-muted-foreground">
                          {group.items
                            .slice(0, 2)
                            .map((item) => item.workName)
                            .join(" · ")}
                          {group.items.length > 2 ? ` +${group.items.length - 2}` : ""}
                        </span>
                      </td>
                      <td className={cn("hidden border-b border-border px-3 py-2 text-xs tabular-nums md:table-cell", overdue && "font-semibold text-destructive")}>
                        {formatDay(nextDue)}
                      </td>
                      <td className="sticky right-0 border-b border-border bg-card px-2 py-2 text-right group-hover:bg-muted/50 sm:px-3">
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 gap-1 rounded-lg px-2 sm:gap-1.5 sm:px-3"
                          onClick={() => setSending({ group, picked: group.items.map((item) => item.id) })}
                        >
                          <Truck className="size-3.5" />
                          <span className="sr-only sm:not-sr-only">Send</span>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border [-webkit-overflow-scrolling:touch]">
            <table className="w-full min-w-[480px] border-separate border-spacing-0 text-sm md:min-w-[760px]">
              <thead className="sticky top-0 z-10 bg-muted text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="w-10 border-b border-border px-2 py-2 sm:w-12 sm:px-3">No.</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Trip</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Clinic</th>
                  <th className="hidden border-b border-border px-3 py-2 md:table-cell">How</th>
                  <th className="hidden border-b border-border px-3 py-2 sm:table-cell">Since</th>
                  <th className="hidden border-b border-border px-3 py-2 lg:table-cell">Items</th>
                  <th className="sticky right-0 z-20 border-b border-border bg-muted px-2 py-2 text-right sm:px-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {wayRows.map((trip, index) => {
                  const how = [trip.modeLabel, trip.carrier, trip.trackingNo ? `#${trip.trackingNo}` : null, trip.handedTo].filter(Boolean).join(" · ");
                  return (
                    <tr key={trip.dispatchId ?? trip.items[0]!.id} className="group hover:bg-muted/50">
                      <td className="border-b border-border px-2 py-2 tabular-nums text-muted-foreground sm:px-3">{index + 1}</td>
                      <td className="border-b border-border px-2 py-2 font-semibold sm:px-3">
                        {trip.challanId ?? "Sent"}
                        <span className="mt-0.5 block text-xs font-normal text-muted-foreground sm:hidden">{formatDay(trip.at)}</span>
                      </td>
                      <td className="border-b border-border px-2 py-2 sm:px-3">
                        <span className="block font-medium">{trip.clientName}</span>
                        <span className="mt-0.5 block max-w-[180px] truncate text-xs text-muted-foreground md:hidden">{how || "—"}</span>
                      </td>
                      <td className="hidden border-b border-border px-3 py-2 text-xs text-muted-foreground md:table-cell">
                        <span className="block max-w-[220px] truncate">{how || "—"}</span>
                      </td>
                      <td className="hidden border-b border-border px-3 py-2 text-xs tabular-nums sm:table-cell">{formatDay(trip.at)}</td>
                      <td className="hidden border-b border-border px-3 py-2 text-xs text-muted-foreground lg:table-cell">
                        <span className="block max-w-[240px] truncate">
                          {trip.items.map((item) => item.workName).join(" · ")}
                        </span>
                      </td>
                      <td className="sticky right-0 border-b border-border bg-card px-2 py-2 text-right group-hover:bg-muted/50 sm:px-3">
                        <div className="inline-flex items-center justify-end gap-1">
                          {trip.dispatchId ? (
                            <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg px-2" aria-label="Print challan" onClick={() => void challanPdf(trip.dispatchId!, false)}>
                              <Printer className="size-3.5" />
                            </Button>
                          ) : null}
                          <Button type="button" size="sm" className="h-8 gap-1 rounded-lg px-2 sm:gap-1.5 sm:px-3" onClick={() => setDelivering(trip)}>
                            <PackageCheck className="size-3.5" />
                            <span className="sr-only sm:not-sr-only">Delivered</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {sending ? <DispatchModal clientName={sending.group.clientName} items={sending.group.items as TripItem[]} preselected={sending.picked} onClose={() => setSending(null)} /> : null}
      {delivering ? <DeliverModal clientName={delivering.clientName} items={delivering.items as TripItem[]} onClose={() => setDelivering(null)} onDone={setMessage} /> : null}
    </Page>
  );
}
