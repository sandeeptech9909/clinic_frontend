import { apiRequest } from "@/api/client";
import { z } from "zod";

/** Stop calling patients (rounds, a break) until resume; optionally close the visit in the room first. */
export function pauseQueue(doctorId: string, input: { paused: boolean; finishCurrent?: boolean; note?: string | null }) {
  return apiRequest(
    { method: "POST", url: `/doctors/${doctorId}/pause`, data: input },
    z.object({ ok: z.literal(true), paused: z.boolean() }),
  );
}

export function callNext(doctorId: string) {
  return apiRequest(
    { method: "POST", url: `/doctors/${doctorId}/next` },
    z.object({ ok: z.literal(true), appointmentId: z.string().nullable() }),
  );
}

export function sendDelay(doctorId: string, minutes: number) {
  return apiRequest({ method: "POST", url: `/doctors/${doctorId}/delay`, data: { minutes } }, z.object({ sent: z.number() }));
}
