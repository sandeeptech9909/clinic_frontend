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
