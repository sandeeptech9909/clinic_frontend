import type { QueryClient } from "@tanstack/react-query";

/**
 * Refreshes every desk list after a save (done, next, walk-in, cancel, payment). Resolves once the queue itself is fresh: a button that acts
 * on the line (Call next, Finish) must not be tapped twice on the old one. The other lists refresh
 * behind it, so no button waits for a dashboard or a patient history.
 * A pop-up that closes after saving does not await this at all.
 * `waitFor`: the list this screen shows, when it is not the queue.
 */
export function invalidateDeskQueries(queryClient: QueryClient, waitFor = "queue") {
  let shown: Promise<void> = Promise.resolve();
  // "patient-history": vitals, Rx and visit changes show in the doctor's history panel.
  for (const key of ["queue", "dashboard-overview", "appointments", "doctor-available-days", "patient-detail", "patients", "patient-history"]) {
    const refreshed = queryClient.invalidateQueries({ queryKey: [key] });
    if (key === waitFor) shown = refreshed;
  }
  return shown;
}

/**
 * Doctor seat / roster changes also refresh session plan banners. Resolves once the doctors
 * themselves are fresh (duty switches and forms read them); the rest refreshes behind it.
 */
export function invalidateDoctorRosterQueries(queryClient: QueryClient) {
  for (const key of ["session", "dashboard-overview", "queue"]) void queryClient.invalidateQueries({ queryKey: [key] });
  return queryClient.invalidateQueries({ queryKey: ["doctors"] });
}
