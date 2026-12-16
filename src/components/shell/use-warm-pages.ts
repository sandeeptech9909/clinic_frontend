"use client";

import { appointmentsQuery } from "@/api/appointments/appointments.api";
import { sessionQuery } from "@/api/auth/auth.api";
import { attendanceQuery, packagesQuery } from "@/api/care/care.api";
import { dashboardOverviewQuery } from "@/api/dashboard/dashboard.api";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { inboxQuery } from "@/api/inbox/inbox.api";
import { labVisitsQuery } from "@/api/lab/lab.api";
import { messagesQuery } from "@/api/messages/messages.api";
import { patientsFirstPageQuery } from "@/api/patients/patients.api";
import { queueQuery } from "@/api/queue/queue.api";
import { receptionistsQuery } from "@/api/staff/staff.api";
import { getClinicToday } from "@/lib/dates";
import { useDeskStore } from "@/stores/desk-store";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

/** Starts the first list a page will ask for. A list that is still fresh is not asked for again. */
function warm(queryClient: QueryClient, path: string) {
  const session = queryClient.getQueryData(sessionQuery.queryKey);
  if (!session) return;
  const today = getClinicToday(session.clinic?.timezone || "Asia/Kolkata");
  const desk = useDeskStore.getState();
  const doctors = queryClient.getQueryData(doctorsQuery.queryKey);
  const own = session.role === "doctor" ? session.doctorId : null;

  switch (path) {
    case "/app":
      return void queryClient.prefetchQuery(dashboardOverviewQuery(today));
    case "/app/queue":
    case "/app/doctor": {
      const first = path === "/app/doctor" ? session.doctorId : null;
      const doctorId = own || desk.doctorId || first || doctors?.[0]?.id;
      const date = path === "/app/doctor" ? today : desk.date || today;
      if (doctorId) void queryClient.prefetchQuery(queueQuery(doctorId, date));
      return;
    }
    case "/app/appointments": {
      const doctorId = session.role === "doctor" ? own || "none" : "all";
      return void queryClient.prefetchQuery(appointmentsQuery({ visitDate: today, doctorId }));
    }
    case "/app/patients":
      return void queryClient.prefetchQuery(patientsFirstPageQuery);
    case "/app/messages":
      return void queryClient.prefetchQuery(messagesQuery);
    case "/app/inbox":
      return void queryClient.prefetchQuery(inboxQuery);
    case "/app/packages":
      return void queryClient.prefetchQuery(packagesQuery);
    case "/app/attendance":
      return void queryClient.prefetchQuery(attendanceQuery(null));
    case "/app/team":
      return void queryClient.prefetchQuery(receptionistsQuery);
    case "/app/lab":
      return void queryClient.prefetchQuery(labVisitsQuery(today));
  }
}

/**
 * The page's data starts loading when the pointer rests on its link (or the finger touches it), not
 * after the page has opened. One listener for the sidebar, the bottom bar and the dashboard cards:
 * a link is only shown to a login that may open it.
 */
export function useWarmPages() {
  const queryClient = useQueryClient();
  useEffect(() => {
    let timer = 0;
    function onIntent(event: Event) {
      window.clearTimeout(timer);
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="/app"]') : null;
      const path = link?.pathname;
      if (!path || path === window.location.pathname) return;
      // Sweeping the pointer down the menu must not ask for every page in it.
      if (event.type === "pointerover") timer = window.setTimeout(() => warm(queryClient, path), 60);
      else warm(queryClient, path);
    }
    const options = { passive: true } as const;
    document.addEventListener("pointerover", onIntent, options);
    document.addEventListener("pointerdown", onIntent, options);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerover", onIntent);
      document.removeEventListener("pointerdown", onIntent);
    };
  }, [queryClient]);
}
