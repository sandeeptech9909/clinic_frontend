"use client";

import Link from "next/link";
import { messagesQuery } from "@/api/messages/messages.api";
import { groupChats } from "../messages/chats";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { CareAlerts } from "@/features/care/care-alerts";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { useDesk } from "@/api/desk/desk";
import { useClinicToday } from "@/lib/clinic-clock";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { ErrorText, Page } from "@/components/shell/page";
import { canUse } from "@/lib/permissions";
import {
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  DashboardLiveTable,
  type PatientRowItem,
} from "./dashboard-live-table";
import { TodayCollection } from "./today-collection";
import { DayClosePanel } from "./day-close-panel";
import { DueAgingPanel } from "./due-aging-panel";
import { PatientDuesPanel } from "./patient-dues-panel";
import { dashboardOverviewQuery } from "@/api/dashboard/dashboard.api";
import {
  BookingsTodayCard,
  CardTitle,
  DashboardStats,
  DoctorsProgressCard,
  DashboardActions,
  moneyToday,
  Panel,
} from "./clinic-overview";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { CalendarCheck } from "lucide-react";
import { isSoloOwner } from "@/lib/roles";
import { SoloPanel } from "@/features/solo/solo-panel";

export function DashboardScreen() {
  // Session + roster suspend into the page Suspense boundary (Next App Router).
  const session = useSuspenseQuery(sessionQuery);
  const doctors = useSuspenseQuery(doctorsQuery);
  const timezone = session.data.clinic?.timezone || "Asia/Kolkata";
  const today = useClinicToday(timezone);
  const overview = useQuery({
    ...dashboardOverviewQuery(today),
    // Never paint yesterday's board after the clinic day rolls forward.
    placeholderData: undefined,
  });
  const queryClient = useQueryClient();
  const [mounted, setMounted] = useState(false);
  const [liveStatusFilter, setLiveStatusFilter] = useState<
    "all" | "serving" | "waiting" | "done" | "whatsapp" | "walkin"
  >("all");

  const role = session.data.role;
  const canCollect = canUse(session.data, "collections");
  // The owner who is also the only doctor: their own lane, with the solo controls on top.
  const soloOwner = isSoloOwner(session.data, doctors.data);
  const ownId = role === "doctor" || soloOwner ? session.data.doctorId : null;
  const canQueue = canUse(session.data, "queue");
  const canDesk = session.data.clinic?.kind !== "lab" && canUse(session.data, "doctorDesk");
  const soloControls = canQueue && canDesk && (soloOwner || (role === "doctor" && session.data.soloDesk === true && !!session.data.doctorId));
  const canPatients = canUse(session.data, "patients");
  const clinic = session.data.clinic;
  const showInbox = canUse(session.data, "messages") && clinic?.allowDedicatedWhatsApp === true;
  const messages = useQuery({...messagesQuery, enabled: showInbox});
  const needsReply = useMemo(() => groupChats(messages.data ?? []).filter(chat => chat.needsReply).length, [messages.data]);
  const roster = doctors.data.filter((doctor) => {
    if (ownId) return doctor.id === ownId;
    return doctor.isActive;
  });

  const lanes = useMemo(
    () => overview.data?.lanes ?? [],
    [overview.data?.lanes],
  );
  const isDoctorLogin = role === "doctor";
  const rows = roster.map((doctor) => {
    const lane = lanes.find((l) => l.doctor.id === doctor.id);
    return {
      doctor,
      waiting: lane?.waiting.filter(p => p.status !== "booked").length ?? 0,
      expected: lane?.waiting.filter(p => p.status === "booked").length ?? 0,
      serving: lane?.nowServing ?? null,
      // Today's checked only — cancelled / no-show are not "done".
      done: lane?.done.filter((card) => card.status === "done").length ?? 0,
      delay: lane?.delayMinutes ?? 0,
      paused: Boolean(lane?.paused),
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
        // Do not treat cancelled / no-show as "checked" — that inflated Done vs the Checked KPI.
        const stage =
          card.status === "cancelled"
            ? "cancelled"
            : card.status === "no_show"
              ? "no_show"
              : "done";
        list.push({
          ...card,
          doctor: {
            id: lane.doctor.id,
            name: lane.doctor.name,
            roomNumber: lane.doctor.roomNumber,
          },
          stage,
        });
      }
    }
    return list;
  }, [lanes]);

  const waiting =
    overview.data?.summary.waiting ?? rows.reduce((s, r) => s + r.waiting + r.expected, 0);
  const inRoom = allPatients.filter(p => p.stage === "waiting" && p.status !== "booked");
  const whatsappWaiting = inRoom.filter(p => p.source === "whatsapp").length;
  const walkinWaiting = inRoom.filter(p => p.source === "walkin").length;

  const serving =
    overview.data?.serving.map((s) => ({
      doctor: { id: s.doctor.id, name: s.doctor.name },
      card: s.card,
    })) ??
    rows.flatMap((r) =>
      r.serving
        ? [
            {
              doctor: { id: r.doctor.id, name: r.doctor.name },
              card: r.serving,
            },
          ]
        : [],
    );

  // Today's completed consultations only (status=done). Lifetime totals stay on the doctors table.
  const doneToday =
    overview.data?.summary.done ??
    allPatients.filter((p) => p.stage === "done").length;

  const totalToday =
    overview.data?.summary.totalToday ?? waiting + serving.length + doneToday;
  const completionRate =
    overview.data?.summary.completionRate ??
    (totalToday > 0 ? Math.round((doneToday / totalToday) * 100) : 0);

  const money = useMemo(() => moneyToday(lanes), [lanes]);
  const { setDesk } = useDesk();
  const router = useRouter();
  const loading = !mounted || (overview.isPending && !overview.data);
  const failed = overview.isError ? overview.error : null;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Drop any cached overview rows that belong to another clinic day.
  useEffect(() => {
    if (!overview.data?.date || overview.data.date === today) return;
    void queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
  }, [overview.data?.date, today, queryClient]);

  useEffect(() => {
    void queryClient.invalidateQueries({
      queryKey: ["dashboard-overview", today],
    });
  }, [today, queryClient]);

  function openQueue(doctorId?: string) {
    const id = doctorId || ownId || roster[0]?.id;
    if (id) setDesk({ doctorId: id, date: today });
    router.push("/app/queue");
  }

  function openDoctor(doctorId?: string) {
    const id = doctorId || ownId || serving[0]?.doctor.id || roster[0]?.id;
    if (id) setDesk({ doctorId: id, date: today });
    router.push("/app/doctor");
  }

  function walkInHref(docId?: string) {
    const id = docId || roster[0]?.id;
    return id
      ? `/app/walk-in?doctorId=${encodeURIComponent(id)}`
      : "/app/walk-in";
  }

  const closesDay = role === "owner" || (role !== "superadmin" && canCollect);
  const showMoney = canCollect || canUse(session.data, "billing");
  const showVisits = canQueue || canDesk;

  return (
    <Page className="crm-desk">
      <header className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1">
        <div className="min-w-0 wrap-anywhere">
        <p className="text-xs font-medium text-muted-foreground">{new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"}).format(new Date(today))} · {clinic?.name}</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Welcome, {session.data.name}</h1>
        </div>
        {showInbox && <Link href="/app/messages" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">
          <WhatsAppIcon className="size-4"/> WhatsApp
          {messages.isSuccess && <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs">{needsReply} to reply</span>}
        </Link>}
      </header>
      {failed ? <ErrorText>{messageOf(failed)}</ErrorText> : null}

      <CareAlerts />

      {soloControls && session.data.doctorId ? (
        <SoloPanel doctorId={session.data.doctorId} clinicName={session.data.clinic?.name ?? "Clinic"} checkInLink={session.data.clinic?.checkInLink} />
      ) : null}

      <DashboardActions
        session={session.data}
        canQueue={canQueue}
        canDesk={canDesk && !soloControls}
        soloOwner={soloOwner}
        canPatients={canPatients}
        walkInHref={soloControls || clinic?.kind === "lab" ? null : walkInHref(rows[0]?.doctor.id)}
        // Called with nothing: passed as it is, the button would hand over its click as the doctor.
        onOpenQueue={() => openQueue()}
      />
      <DashboardStats
        total={totalToday}
        waiting={inRoom.length}
        whatsappWaiting={whatsappWaiting}
        walkinWaiting={walkinWaiting}
        done={doneToday}
        completionRate={completionRate}
        money={money}
        showMoney={showMoney && (!isDoctorLogin || session.data.soloDesk === true)}
        avgConsultMinutes={overview.data?.summary.avgConsultMinutes ?? 8}
        loading={loading}
      />

      {showVisits && <DashboardLiveTable
        patients={allPatients}
        doctors={roster}
        statusFilter={liveStatusFilter}
        onStatusFilterChange={setLiveStatusFilter}
        openQueue={canQueue ? openQueue : undefined}
        openDoctor={canDesk ? openDoctor : undefined}
      />}

      {showVisits && !ownId && <div className="grid grid-cols-1 items-stretch gap-2.5 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="lg:col-span-2">
          <DoctorsProgressCard rows={rows} onOpenQueue={canQueue ? openQueue : undefined} />
        </div>
        <BookingsTodayCard lanes={lanes} />
      </div>}

      {showMoney && <div className={closesDay ? "grid items-start gap-2.5 lg:grid-cols-[2fr_1fr]" : ""}>
        <TodayCollection
          lanes={lanes}
          title={isDoctorLogin ? "Your collection today" : "Today's collection"}
          canManageRefunds={role === "owner" || (!isDoctorLogin && canCollect)}
        />
        {closesDay ? <DayCloseCard date={today} /> : null}
      </div>}

      {/* Dues: the owner, and logins the owner gave Fees and day close. Each hides itself when empty. */}
      {closesDay ? (
        <div className="grid grid-cols-1 items-start gap-2.5 lg:grid-cols-2 [&>*]:min-w-0">
          <DueAgingPanel />
          <PatientDuesPanel />
        </div>
      ) : null}

    </Page>
  );
}
function messageOf(error: unknown) {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The desk could not load.";
}

/** Day close is an evening job: one button here, the full tally in a window. */
function DayCloseCard({ date }: { date: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Panel>
      <CardTitle title="Day close" hint="Count the cash drawer and close today" />
      <Button type="button" variant="outline" className="mt-3 h-10 gap-1.5 rounded-xl font-semibold" onClick={() => setOpen(true)}>
        <CalendarCheck className="size-4 text-primary" />
        Close the day
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Day close" size="lg">
        <DayClosePanel date={date} />
      </Modal>
    </Panel>
  );
}
