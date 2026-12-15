import type { QueryClient } from "@tanstack/react-query";

/** A visit change (done, next, walk-in, cancel) must refresh queue, dashboard, appointments, and phone lookup. */
export function invalidateDeskQueries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["queue"] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] }),
    queryClient.invalidateQueries({ queryKey: ["appointments"] }),
    queryClient.invalidateQueries({ queryKey: ["doctor-available-days"] }),
    queryClient.invalidateQueries({ queryKey: ["patient-detail"] }),
    queryClient.invalidateQueries({ queryKey: ["patients"] }),
    // Vitals, Rx and visit changes show in the doctor's history panel.
    queryClient.invalidateQueries({ queryKey: ["patient-history"] }),
  ]);
}

/** Doctor seat / roster changes also refresh session plan banners. */
export function invalidateDoctorRosterQueries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["doctors"] }),
    queryClient.invalidateQueries({ queryKey: ["session"] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] }),
    queryClient.invalidateQueries({ queryKey: ["queue"] }),
  ]);
}
