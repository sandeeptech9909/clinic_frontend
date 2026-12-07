import { apiRequest } from "@/api/client";
import { z } from "zod";

/** Stop calling patients (rounds, a break) until resume; optionally close the visit in the room first. */
export function pauseQueue(
  doctorId: string,
  input: { paused: boolean; finishCurrent?: boolean; note?: string | null; backInMinutes?: number | null },
) {
  return apiRequest(
    { method: "POST", url: `/doctors/${doctorId}/pause`, data: input },
    // `told`: how many waiting patients got the WhatsApp (pause notice, or "come in now" on resume).
    z.object({ ok: z.literal(true), paused: z.boolean(), told: z.number().catch(0) }),
  );
}

export function callNext(doctorId: string) {
  return apiRequest(
    { method: "POST", url: `/doctors/${doctorId}/next` },
    z.object({
      ok: z.literal(true),
      appointmentId: z.string().nullable(),
      called: z.object({ tokenNo: z.number(), patientName: z.string() }).nullable().optional().catch(null),
      nextAt: z.string().nullable().optional().catch(null),
    }),
  );
}

export function sendDelay(doctorId: string, minutes: number) {
  return apiRequest({ method: "POST", url: `/doctors/${doctorId}/delay`, data: { minutes } }, z.object({ sent: z.number() }));
}
