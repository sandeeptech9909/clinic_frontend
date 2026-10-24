"use client";

import { ResponsiveTable } from "@/components/ui/responsive-table";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { useDesk } from "@/api/desk/desk";
import { getClinicToday } from "@/lib/dates";
import { doctorsQuery, type Doctor } from "@/api/doctors/doctors.api";
import { addWalkIn, type QueueCard } from "@/api/queue/queue.api";
import { ErrorText, Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { isDeskRole, isOwnerRole } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  MessageCircle,
  Plus,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DashboardLiveTable, type PatientRowItem } from "./dashboard-live-table";
import { dashboardOverviewQuery } from "@/api/dashboard/dashboard.api";

export function DashboardScreen() {
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const timezone = session.data?.clinic?.timezone || "Asia/Kolkata";
  const today = getClinicToday(timezone);
  const overview = useQuery(dashboardOverviewQuery(today));
  const queryClient = useQueryClient();
  const [mounted, setMounted] = useState(false);
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInDoctorId, setWalkInDoctorId] = useState<string | null>(null);
  const [tokenCreatedToast, setTokenCreatedToast] = useState<{ tokenNo: number; doctorName: string } | null>(null);

  const role = session.data?.role;
  const ownId = role === "doctor" ? session.data?.doctorId : null;
  const desk = isDeskRole(role);
  const owner = isOwnerRole(role);
  const staffName = mounted ? (session.data?.name ?? "Team") : "Team";
  const roster = (doctors.data ?? []).filter((doctor) => {
    if (ownId) return doctor.id === ownId;
    return doctor.isActive;
  });

  const lanes = useMemo(() => overview.data?.lanes ?? [], [overview.data?.lanes]);
  const rows = roster.map((doctor) => {
    const lane = lanes.find((l) => l.doctor.id === doctor.id);
    return {
      doctor,
      waiting: lane?.waiting.length ?? 0,
      serving: lane?.nowServing ?? null,
      done: lane?.done.length ?? 0,
      delay: lane?.delayMinutes ?? 0,
      next: lane?.waiting[0] ?? null,
    };
  });

  const allPatients: PatientRowItem[] = useMemo(() => {
    const list: PatientRowItem[] = [];
    for (const lane of lanes) {
      if (lane.nowServing) {
        list.push({
          ...lane.nowServing,
          doctor: {
            id: lane.doctor.id,
            name: lane.doctor.name,
            roomNumber: lane.doctor.roomNumber,
          },
          stage: "serving",
        });
      }
      for (const card of lane.waiting) {
        list.push({
          ...card,
          doctor: {
            id: lane.doctor.id,
            name: lane.doctor.name,
            roomNumber: lane.doctor.roomNumber,
          },
          stage: "waiting",
        });
      }
      for (const card of lane.done) {
        list.push({
          ...card,
          doctor: {
            id: lane.doctor.id,
            name: lane.doctor.name,
            roomNumber: lane.doctor.roomNumber,
          },
          stage: "done",
        });
      }
    }
    return list;
  }, [lanes]);

  const waiting = overview.data?.summary.waiting ?? rows.reduce((s, r) => s + r.waiting, 0);
  const whatsappWaiting = overview.data?.summary.whatsappWaiting ?? 0;
  const walkinWaiting = overview.data?.summary.walkinWaiting ?? 0;

  const serving =
    overview.data?.serving.map((s) => ({
      doctor: { id: s.doctor.id, name: s.doctor.name },
      card: s.card,
    })) ?? rows.flatMap((r) => (r.serving ? [{ doctor: { id: r.doctor.id, name: r.doctor.name }, card: r.serving }] : []));

  const done = overview.data?.summary.done ?? rows.reduce((s, r) => s + r.done, 0);
  const late = rows.filter((row) => row.delay > 0);

  const totalToday = overview.data?.summary.totalToday ?? (waiting + serving.length + done);
  const completionRate =
    overview.data?.summary.completionRate ?? (totalToday > 0 ? Math.round((done / totalToday) * 100) : 0);

  const nextUp =
    overview.data?.nextUp.map((item) => ({
      doctor: { id: item.doctor.id, name: item.doctor.name },
      card: item.card,
    })) ?? [];

  const { setDesk } = useDesk();
  const router = useRouter();
  const loading = !mounted || (overview.isPending && !overview.data) || (doctors.isPending && !doctors.data);
  const failed = overview.isError ? overview.error : doctors.isError ? doctors.error : null;

  useEffect(() => {
    setMounted(true);
  }, []);

  function openQueue(doctorId: string) {
    setDesk({ doctorId, date: today });
    router.push("/app/queue");
  }

  function handleOpenWalkIn(docId?: string) {
    setWalkInDoctorId(docId || roster[0]?.id || null);
    setWalkInOpen(true);
  }

  const greeting = getGreeting();
  const dateFormatted = getCleanToday();

  return (
    <Page className="gap-4 sm:gap-5">
      {failed ? <ErrorText>{messageOf(failed)}</ErrorText> : null}

      {tokenCreatedToast ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
          <p>
            Token <strong>#{tokenCreatedToast.tokenNo}</strong> issued for {tokenCreatedToast.doctorName}.
          </p>
          <button type="button" onClick={() => setTokenCreatedToast(null)} className="rounded-md p-1 hover:bg-emerald-500/20" aria-label="Dismiss">
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <PageHeader
        title={`${greeting}, ${staffName}`}
        detail={`${dateFormatted} · ${roster.length} doctor${roster.length === 1 ? "" : "s"} on duty`}
        action={
          <>
            {desk ? (
              <Button type="button" size="sm" onClick={() => handleOpenWalkIn()}>
                <Plus className="size-3.5" />
                Walk-in
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (roster[0]) openQueue(roster[0].id);
                else router.push("/app/queue");
              }}
            >
              Open queue
              <ArrowRight className="size-3.5" />
            </Button>
          </>
        }
      />

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <KpiCard label="Waiting" value={waiting} hint={waiting > 0 ? `${whatsappWaiting} WhatsApp · ${walkinWaiting} walk-in` : "Lobby is clear"} />
          <KpiCard label="In room" value={serving.length} hint={serving.length ? `${serving.length} consult${serving.length === 1 ? "" : "s"} now` : "Rooms are free"} live={serving.length > 0} />
          <KpiCard label="Done" value={done} hint={totalToday > 0 ? `${completionRate}% of today` : "No visits yet"} />
          <KpiCard label="Delayed" value={late.length} hint={late.length ? `${late.length} lane${late.length === 1 ? "" : "s"} behind` : "On time"} hot={late.length > 0} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <RoomBoard pending={loading} serving={mounted ? serving : []} onOpen={openQueue} />
        <NextBoard pending={loading} nextUp={mounted ? nextUp : []} onOpen={openQueue} />
      </div>

      <Panel className="overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">Doctors</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Today&apos;s lanes</p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">{rows.length} on roster</span>
        </div>
        {loading ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-16 rounded-lg" />
            <Skeleton className="h-16 rounded-lg" />
          </div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-muted-foreground">
            {owner ? "Add doctors to start queues." : "No active doctors yet."}
            {owner ? (
              <div className="mt-3">
                <Button type="button" variant="outline" size="sm" onClick={() => router.push("/app/doctors")}>
                  Add doctor
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <ResponsiveTable className=" w-full min-w-[720px] table-fixed border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="w-[34%] px-4 py-2.5">Doctor</th>
                  <th className="w-[24%] px-4 py-2.5">Now</th>
                  <th className="w-[10%] px-4 py-2.5 text-right">Wait</th>
                  <th className="w-[10%] px-4 py-2.5 text-right">Done</th>
                  <th className="w-[22%] px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ doctor, waiting: w, serving: s, done: d, delay: del, next: n }) => (
                  <DoctorLaneRow
                    key={doctor.id}
                    doctor={doctor}
                    today={today}
                    waiting={w}
                    serving={s}
                    done={d}
                    delay={del}
                    next={n}
                    onOpen={() => openQueue(doctor.id)}
                    onAddWalkIn={() => handleOpenWalkIn(doctor.id)}
                    canWalkIn={desk}
                  />
                ))}
              </tbody>
            </ResponsiveTable>
          </div>
        )}
      </Panel>

      <DashboardLiveTable patients={allPatients} doctors={roster} onOpenDesk={openQueue} />

      {desk ? (
        <DashboardWalkInModal
          open={walkInOpen}
          onClose={() => setWalkInOpen(false)}
          doctors={roster}
          selectedDoctorId={walkInDoctorId}
          onSuccess={(tokenNo, doctorName) => {
            setTokenCreatedToast({ tokenNo, doctorName });
            playCallingChime();
            queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
            queryClient.invalidateQueries({ queryKey: ["queue"] });
          }}
        />
      ) : null}
    </Page>
  );
}

function DoctorLaneRow({
  doctor,
  today,
  waiting,
  serving,
  done,
  delay,
  next,
  onOpen,
  onAddWalkIn,
  canWalkIn = true,
}: {
  doctor: Doctor;
  today: string;
  waiting: number;
  serving: QueueCard | null;
  done: number;
  delay: number;
  next: QueueCard | null;
  onOpen: () => void;
  onAddWalkIn: () => void;
  canWalkIn?: boolean;
}) {
  const away = doctor.leaves.some((leave) => leave.leaveDate.slice(0, 10) === today);
  const status = away ? "Leave" : delay > 0 ? `+${delay}m late` : serving ? "In room" : "Ready";

  return (
    <tr className="border-b border-border/70 last:border-0">
      <td data-label="Doctor" className="px-4 py-3 align-middle">
        <p className="truncate font-medium text-foreground">{doctor.name}</p>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
          {doctor.specialty ?? "General"} · {status}
        </p>
      </td>
      <td data-label="Now" className="px-4 py-3 align-middle">
        {serving ? (
          <span className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 font-mono text-xs font-semibold text-primary">#{serving.tokenNo}</span>
            <span className="truncate">{serving.patientName.split(" ")[0]}</span>
          </span>
        ) : next ? (
          <span className="text-muted-foreground">Next #{next.tokenNo}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td data-label="Waiting" className="px-4 py-3 text-right align-middle font-medium tabular-nums">{waiting}</td>
      <td data-label="Done" className="px-4 py-3 text-right align-middle tabular-nums text-muted-foreground">{done}</td>
      <td data-label="Actions" className="px-4 py-3 align-middle">
        <div className="flex justify-end gap-1.5 whitespace-nowrap">
          {canWalkIn ? (
            <Button type="button" variant="ghost" size="sm" onClick={onAddWalkIn}>
              Walk-in
            </Button>
          ) : null}
          <Button type="button" variant="outline" size="sm" onClick={onOpen}>
            Queue
          </Button>
        </div>
      </td>
    </tr>
  );
}

function KpiCard({
  label,
  value,
  hint,
  live = false,
  hot = false,
}: {
  label: string;
  value: number;
  hint?: string;
  live?: boolean;
  hot?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border bg-card px-3.5 py-3.5 sm:px-4",
        hot ? "border-destructive/35 bg-destructive/5" : "border-border",
        live && "border-primary/30",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
        {live ? <span className="size-1.5 rounded-full bg-primary" /> : null}
      </div>
      <p className="mt-2 text-[28px] font-semibold leading-none tabular-nums tracking-tight">{value}</p>
      {hint ? <p className="mt-2 truncate text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function RoomBoard({
  pending,
  serving,
  onOpen,
}: {
  pending: boolean;
  serving: Array<{ doctor: { id: string; name: string }; card: QueueCard }>;
  onOpen: (doctorId: string) => void;
}) {
  return (
    <Panel className="flex min-h-48 flex-col">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Now in room</h2>
        <span className="text-xs text-muted-foreground">{serving.length}</span>
      </div>
      {pending ? (
        <Skeleton className="mt-4 h-16 rounded-lg" />
      ) : serving.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground">No consultation in progress.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-1">
          {serving.map(({ doctor, card }) => (
            <li key={card.id}>
              <button
                type="button"
                onClick={() => onOpen(doctor.id)}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 font-mono text-xs font-semibold text-primary">
                  #{card.tokenNo}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{card.patientName}</span>
                <span className="hidden max-w-[40%] truncate text-xs text-muted-foreground sm:block">{doctor.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function NextBoard({
  pending,
  nextUp,
  onOpen,
}: {
  pending: boolean;
  nextUp: Array<{ doctor: { id: string; name: string }; card: QueueCard }>;
  onOpen: (doctorId: string) => void;
}) {
  return (
    <Panel className="flex min-h-48 flex-col">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Up next</h2>
        <span className="text-xs text-muted-foreground">{nextUp.length}</span>
      </div>
      {pending ? (
        <Skeleton className="mt-4 h-16 rounded-lg" />
      ) : nextUp.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground">Nobody waiting.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-1">
          {nextUp.map(({ doctor, card }, index) => (
            <li key={card.id}>
              <button
                type="button"
                onClick={() => onOpen(doctor.id)}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted"
              >
                <span className="w-5 shrink-0 text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                <span className="shrink-0 font-mono text-sm font-semibold">#{card.tokenNo}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{card.patientName}</span>
                <span className="hidden max-w-[40%] truncate text-xs text-muted-foreground sm:block">{doctor.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function DashboardWalkInModal({
  open,
  onClose,
  doctors,
  selectedDoctorId,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  doctors: Doctor[];
  selectedDoctorId: string | null;
  onSuccess: (tokenNo: number, doctorName: string) => void;
}) {
  const [doctorId, setDoctorId] = useState(selectedDoctorId || doctors[0]?.id || "");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("male");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [consent, setConsent] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const defaultDoctorId = doctors[0]?.id;
  useEffect(() => {
    if (selectedDoctorId) setDoctorId(selectedDoctorId);
    else if (defaultDoctorId) setDoctorId(defaultDoctorId);
  }, [selectedDoctorId, defaultDoctorId]);

  const mutation = useMutation({
    mutationFn: addWalkIn,
    onSuccess: (res) => {
      const doc = doctors.find((d) => d.id === doctorId);
      onSuccess(res.tokenNo, doc?.name || "Doctor");
      setFirstName("");
      setLastName("");
      setGender("male");
      setPhone("");
      setAge("");
      setGuardianName("");
      setError(null);
      onClose();
    },
    onError: (err) => {
      setError(messageOf(err));
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!doctorId) {
      setError("Please select a doctor lane.");
      return;
    }
    if (!firstName.trim()) {
      setError("First name is required.");
      return;
    }
    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length !== 10) {
      setError("Please provide a valid 10-digit mobile number for WhatsApp turn alerts.");
      return;
    }
    setError(null);
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    mutation.mutate({
      doctorId,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      name: fullName,
      gender,
      phone: cleanPhone,
      age: age ? Number(age) : null,
      guardianName: guardianName.trim() || null,
      consent,
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Walk-in"
      description="Issue a token. The patient gets turn updates on WhatsApp."
    >
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        {error ? (
          <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Doctor Lane Selection */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Select Doctor Lane
          </label>
          <select
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            {doctors.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.name} ({doc.specialty || "General OPD"})
              </option>
            ))}
          </select>
        </div>

        {/* First & Last Name */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              First Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Rahul"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Last Name
            </label>
            <input
              type="text"
              placeholder="e.g. Sharma"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        {/* Gender Selection */}
        <div>
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 block">
            Patient Gender *
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(["male", "female", "other"] as const).map((g) => {
              const isSelected = gender === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold capitalize transition-all cursor-pointer",
                    isSelected
                      ? "border-primary bg-primary/10 text-primary shadow-2xs ring-1 ring-primary"
                      : "border-border/70 bg-card/60 text-muted-foreground hover:bg-card hover:text-foreground",
                  )}
                >
                  <span>{g === "male" ? "👨 Male" : g === "female" ? "👩 Female" : "🧑 Other"}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Age & WhatsApp Phone */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Age (Years) *
            </label>
            <input
              type="number"
              required
              min={1}
              max={120}
              placeholder="e.g. 32"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
              <MessageCircle className="size-3 text-emerald-600 dark:text-emerald-400" />
              WhatsApp Phone *
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                +91
              </span>
              <input
                type="tel"
                required
                maxLength={10}
                placeholder="9876543210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-border bg-background pl-10 pr-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Guardian Name if child */}
        {age && Number(age) < 18 ? (
          <div className="space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Guardian / Caregiver (Required under 18) *
            </label>
            <input
              type="text"
              required
              placeholder="Parent or Guardian Name"
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        ) : null}

        {/* WhatsApp Notification Consent */}
        <label className="flex items-center gap-2.5 text-xs text-muted-foreground cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="size-4 rounded text-primary focus:ring-primary"
          />
          <span>Send automatic queue updates and token pass via WhatsApp</span>
        </label>

        {/* Submit Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border/60">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" variant="default" size="sm" disabled={mutation.isPending} className="cursor-pointer">
            {mutation.isPending ? "Generating Token..." : "Issue Token & Add to Queue"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* -------------------------------------------------------------------------
 * AUDIO & FORMATTING HELPERS
 * ------------------------------------------------------------------------- */
function playCallingChime() {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.15, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };
    playTone(587.33, now, 0.28);
    playTone(880, now + 0.16, 0.38);
  } catch {
    // Ignore audio restrictions
  }
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getCleanToday() {
  const d = new Date();
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
  return formatted.replace(/\./g, "").trim();
}

function messageOf(error: unknown) {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The desk could not load.";
}
