"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError, clearToken, getToken } from "@/api/client";
import { labHandover, markLabPaid, markOnTheWay, markReached, myLabVisitsQuery, setSampleStatus, type MyLabVisit } from "@/api/lab/lab.api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { useClinicToday } from "@/lib/clinic-clock";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bike, Building2, CheckCircle2, Clock, DoorOpen, LogOut, MapPin, Navigation, Phone, TestTube, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * A collector's day on a phone: the home visits it is sent on in time order, with the address to
 * go to, the number to call, what to collect and how much to take. Nothing else of the lab.
 */
export function CollectorScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useQuery({ ...sessionQuery, enabled: typeof window !== "undefined" });
  const timezone = session.data?.clinic?.timezone ?? "Asia/Kolkata";
  const today = useClinicToday(timezone);
  const [day, setDay] = useState<0 | 1>(0);
  const date = day === 0 ? today : addDays(today, 1);
  const role = session.data?.role;
  const allowed = role === "collector" || role === "owner" || role === "receptionist";
  const visits = useQuery({ ...myLabVisitsQuery(date), enabled: allowed });
  const rejected = session.error instanceof ApiError && (session.error.status === 401 || session.error.status === 403);

  useEffect(() => {
    if ((session.isFetched && !session.data && !getToken()) || rejected) {
      clearToken();
      router.replace("/login");
    } else if (role && !allowed) {
      router.replace("/app");
    }
  }, [allowed, rejected, role, router, session.data, session.isFetched]);

  function signOut() {
    clearToken();
    queryClient.clear();
    router.replace("/login");
  }

  const rows = visits.data ?? [];
  const open = rows.filter((row) => row.lab.sampleStatus === "booked");
  const done = rows.filter((row) => row.lab.sampleStatus !== "booked");
  const toCollect = rows.filter((row) => row.paymentStatus !== "paid").reduce((sum, row) => sum + row.total, 0);
  const myId = session.data?.id;
  // Samples taken and cash taken today that have not reached the lab yet.
  const carrying = rows.filter((row) => row.lab.sampleStatus !== "booked" && !row.lab.handedOverAt).length;
  const cashOut = rows
    .filter((row) => row.paymentStatus === "paid" && row.paymentMode === "cash" && row.lab.paidTo?.staffId === myId && !row.lab.cashHandedOverAt)
    .reduce((sum, row) => sum + row.total, 0);
  const handover = useMutation({
    mutationFn: () => labHandover(date),
    onSuccess: async (result) => {
      toast.success(`Handed in at the lab: ${result.samples} samples${result.cash ? ` and ₹${result.cash.toLocaleString("en-IN")} cash` : ""}.`);
      await queryClient.invalidateQueries({ queryKey: ["lab-my-visits"] });
    },
    onError: (error) => toast.error(error),
  });

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{session.data?.clinic?.name ?? "Lab"}</p>
            <p className="truncate text-[11px] text-muted-foreground">My collections · {session.data?.name}</p>
          </div>
          {role === "collector" ? (
            <Button size="sm" variant="ghost" onClick={signOut} aria-label="Sign out">
              <LogOut /> Sign out
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => router.push("/app/lab")}>
              Back to desk
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto flex max-w-xl flex-col gap-3 px-4 py-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-card p-1" role="tablist" aria-label="Day">
          {(["Today", "Tomorrow"] as const).map((label, index) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={day === index}
              onClick={() => setDay(index as 0 | 1)}
              className={cn("rounded-lg py-2 text-sm font-semibold", day === index ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="To visit" value={String(open.length)} />
          <Stat label="To collect" value={`₹${toCollect.toLocaleString("en-IN")}`} />
          <Stat label="Cash with me" value={`₹${cashOut.toLocaleString("en-IN")}`} tone="good" />
        </div>

        {carrying > 0 || cashOut > 0 ? (
          <div className="flex items-center gap-3 rounded-2xl border border-success/30 bg-success/5 px-4 py-3">
            <Building2 className="size-5 shrink-0 text-success" />
            <p className="min-w-0 flex-1 text-xs">
              <span className="block font-semibold">Back at the lab?</span>
              Hand in {carrying} {carrying === 1 ? "sample" : "samples"}
              {cashOut ? ` and ₹${cashOut.toLocaleString("en-IN")} cash` : ""}.
            </p>
            <Button size="sm" loading={handover.isPending} onClick={() => handover.mutate()}>
              Handed in
            </Button>
          </div>
        ) : null}

        {visits.isPending ? (
          <>
            <Skeleton className="h-48 rounded-2xl" />
            <Skeleton className="h-48 rounded-2xl" />
          </>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
            <Bike className="size-8 text-primary" />
            <p className="mt-3 text-sm font-semibold">No home visits {day === 0 ? "today" : "tomorrow"}</p>
            <p className="mt-1 text-xs text-muted-foreground">When the lab sends you on a home collection, it shows up here.</p>
          </div>
        ) : (
          <>
            {open.map((row) => (
              <VisitCard key={row.id} row={row} />
            ))}
            {done.length ? <p className="mt-2 px-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">Done</p> : null}
            {done.map((row) => (
              <VisitCard key={row.id} row={row} />
            ))}
          </>
        )}
      </main>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" }) {
  return (
    <div className={cn("rounded-xl border border-border bg-card px-2 py-2.5", tone === "good" && "border-success/30 bg-success/5")}>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-base font-bold tabular-nums">{value}</p>
    </div>
  );
}

function VisitCard({ row }: { row: MyLabVisit }) {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["lab-my-visits"] });
  const onTheWay = useMutation({
    mutationFn: () => markOnTheWay(row.id),
    onSuccess: async () => {
      toast.success("The patient is told you are on the way.");
      await refresh();
    },
    onError: (error) => toast.error(error),
  });
  const collected = useMutation({
    mutationFn: () => setSampleStatus(row.id, "collected"),
    onSuccess: async () => {
      toast.success("Sample collected. The patient is told on WhatsApp.");
      await refresh();
    },
    onError: (error) => toast.error(error),
  });
  const pay = useMutation({
    mutationFn: (mode: "cash" | "upi") => markLabPaid(row.id, mode),
    onSuccess: async (_data, mode) => {
      toast.success(`₹${row.total.toLocaleString("en-IN")} taken by ${mode === "cash" ? "cash" : "UPI"}.`);
      await refresh();
    },
    onError: (error) => toast.error(error),
  });
  const reached = useMutation({
    mutationFn: () => markReached(row.id),
    onSuccess: async () => refresh(),
    onError: (error) => toast.error(error),
  });
  const done = row.lab.sampleStatus !== "booked";
  const address = row.lab.address;
  const directions = address ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${address.line} ${address.pincode}`)}` : null;

  return (
    <article className={cn("rounded-2xl border border-border bg-card p-4 shadow-sm", done && "opacity-70")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
            <Clock className="size-3.5" /> {row.timeSlot ?? "Any time today"}
          </p>
          <p className="mt-1 truncate text-base font-bold">{row.patientName}</p>
          <p className="text-[11px] text-muted-foreground">{[row.age != null ? `${row.age} y` : null, row.gender, `#${row.tokenNo}`].filter(Boolean).join(" · ")}</p>
        </div>
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-bold", row.paymentStatus === "paid" ? "bg-success/10 text-success" : "bg-warning/10 text-warning")}>
          ₹{row.total.toLocaleString("en-IN")} {row.paymentStatus === "paid" ? `paid${row.paymentMode ? ` · ${row.paymentMode.toUpperCase()}` : ""}` : "to take"}
        </span>
      </div>

      {address ? (
        <p className="mt-3 flex items-start gap-1.5 text-sm">
          <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            {address.line}, {address.pincode}
            {address.landmark ? <span className="block text-xs text-muted-foreground">Near {address.landmark}</span> : null}
          </span>
        </p>
      ) : null}

      <div className="mt-3 rounded-xl bg-muted/40 px-3 py-2 text-xs">
        <p className="flex items-center gap-1.5 font-semibold">
          <TestTube className="size-3.5 text-primary" /> What to collect
        </p>
        <ul className="mt-1 space-y-0.5">
          {row.lab.tests.map((test) => (
            <li key={test.id}>
              {test.name}
              {test.includes?.length ? <span className="text-muted-foreground"> ({test.includes.join(", ")})</span> : null}
            </li>
          ))}
        </ul>
        {row.lab.fastingHours > 0 ? <p className="mt-1.5 font-semibold text-amber-700">Fasting {row.lab.fastingHours} h: ask if the patient ate.</p> : null}
      </div>

      {!done ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {row.phone ? (
            <Button variant="outline" render={<a href={`tel:${row.phone}`} />} nativeButton={false}>
              <Phone /> Call
            </Button>
          ) : (
            <span />
          )}
          {directions ? (
            <Button variant="outline" render={<a href={directions} target="_blank" rel="noreferrer" />} nativeButton={false}>
              <Navigation /> Directions
            </Button>
          ) : null}
          {row.lab.reachedAt ? (
            <p className="col-span-2 text-center text-xs font-semibold text-amber-700">At the patient&apos;s home</p>
          ) : row.lab.onTheWayAt ? (
            <Button className="col-span-2" variant="outline" loading={reached.isPending} onClick={() => reached.mutate()}>
              <DoorOpen /> I have reached
            </Button>
          ) : (
            <Button className="col-span-2" variant="outline" loading={onTheWay.isPending} onClick={() => onTheWay.mutate()}>
              <Bike /> I am on the way
            </Button>
          )}
        </div>
      ) : null}

      {row.paymentStatus !== "paid" && row.total > 0 ? (
        <div className="mt-3 flex items-center gap-2 border-t border-border/70 pt-3">
          <Wallet className="size-4 shrink-0 text-warning" />
          <span className="flex-1 text-xs font-semibold">Take ₹{row.total.toLocaleString("en-IN")}</span>
          <Button size="sm" variant="outline" loading={pay.isPending && pay.variables === "cash"} disabled={pay.isPending} onClick={() => pay.mutate("cash")}>
            Cash
          </Button>
          <Button size="sm" variant="outline" loading={pay.isPending && pay.variables === "upi"} disabled={pay.isPending} onClick={() => pay.mutate("upi")}>
            UPI
          </Button>
        </div>
      ) : null}

      {!done ? (
        <Button className="mt-3 w-full" size="lg" loading={collected.isPending} onClick={() => collected.mutate()}>
          <CheckCircle2 /> Sample collected
        </Button>
      ) : (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-sm font-semibold text-success">
          <CheckCircle2 className="size-4" /> {row.lab.handedOverAt ? "Sample at the lab" : "Sample collected · with you"}
        </p>
      )}
    </article>
  );
}
