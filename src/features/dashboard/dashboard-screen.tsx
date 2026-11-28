"use client";

import { CareAlerts } from "@/features/care/care-alerts";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { useDesk } from "@/api/desk/desk";
import { useClinicToday } from "@/lib/clinic-clock";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { ErrorText, Page } from "@/components/shell/page";
import { isDeskRole, isOwnerRole } from "@/lib/roles";
import { canUse } from "@/lib/permissions";
import {
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import {} from "lucide-react";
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
  DashboardStats,
  DoctorsProgressCard,
  FrontDeskCard,
  moneyToday,
  PatientFlowCard,
  PatientsChartCard,
  TurnUpCard,
  VisitMixCard,
} from "./clinic-overview";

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
  const ownId = role === "doctor" ? session.data.doctorId : null;
  const desk = isDeskRole(role, session.data?.soloDesk === true);
  const owner = isOwnerRole(role);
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
      waiting: lane?.waiting.length ?? 0,
      serving: lane?.nowServing ?? null,
      // Today's checked only — cancelled / no-show are not "done".
      done: lane?.done.filter((card) => card.status === "done").length ?? 0,
      patientsCheckedTotal: lane?.patientsCheckedTotal ?? 0,
      delay: lane?.delayMinutes ?? 0,
      paused: Boolean(lane?.paused),
      next: lane?.waiting[0] ?? null,
      line: lane?.waiting ?? [],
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
    overview.data?.summary.waiting ?? rows.reduce((s, r) => s + r.waiting, 0);
  const whatsappWaiting = overview.data?.summary.whatsappWaiting ?? 0;
  const walkinWaiting = overview.data?.summary.walkinWaiting ?? 0;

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

  return (
    <Page>
      {failed ? <ErrorText>{messageOf(failed)}</ErrorText> : null}

      <CareAlerts />

      {/* One even board: four numbers, then the charts, then the people. Each row lines up. */}
      <div className="grid grid-cols-2 items-stretch gap-3 xl:grid-cols-4">
        <div className="col-span-2 xl:col-span-4">
          <DashboardStats
            total={totalToday}
            waiting={waiting}
            whatsappWaiting={whatsappWaiting}
            walkinWaiting={walkinWaiting}
            done={doneToday}
            completionRate={completionRate}
            money={money}
            showMoney={!isDoctorLogin || session.data?.soloDesk === true}
            avgConsultMinutes={overview.data?.summary.avgConsultMinutes ?? 8}
            loading={loading}
          />
        </div>
        <div className="col-span-2">
          <PatientsChartCard
            rows={rows}
            owner={owner && mounted}
            today={today}
            loading={loading}
          />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <TurnUpCard lanes={lanes} />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <VisitMixCard lanes={lanes} />
        </div>
        <div className="col-span-2">
          <DoctorsProgressCard rows={rows} onOpenQueue={openQueue} />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <PatientFlowCard lanes={lanes} onOpenQueue={openQueue} />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <FrontDeskCard
            desk={desk}
            walkInHref={walkInHref(rows[0]?.doctor.id)}
            onOpenQueue={openQueue}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 xl:grid-cols-2 [&>*]:min-w-0">
        <TodayCollection
          lanes={lanes}
          title={isDoctorLogin ? "Your collection today" : "Today's collection"}
          canManageRefunds={
            session.data.role === "owner" || (!isDoctorLogin && canCollect)
          }
        />
        {/* Dues and day close: the owner, and logins the owner gave Fees and day close. */}
        {session.data.role === "owner" || (session.data.role !== "superadmin" && canCollect) ? (
          <>
            <DueAgingPanel />
            <PatientDuesPanel />
            <DayClosePanel date={today} />
          </>
        ) : null}
      </div>
      <DashboardLiveTable
        patients={allPatients}
        doctors={roster}
        statusFilter={liveStatusFilter}
        onStatusFilterChange={setLiveStatusFilter}
        onOpenDesk={(doctorId, stage) =>
          stage === "serving" ? openDoctor(doctorId) : openQueue(doctorId)
        }
      />
    </Page>
  );
}
function messageOf(error: unknown) {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The desk could not load.";
}
