import type { QueryClient } from "@tanstack/react-query";

/** A visit change (done, next, walk-in, cancel) must refresh queue, dashboard, and appointments. */
export function invalidateDeskQueries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["queue"] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] }),
    queryClient.invalidateQueries({ queryKey: ["appointments"] }),
    queryClient.invalidateQueries({ queryKey: ["patient-detail"] }),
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
