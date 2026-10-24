import { apiRequest } from "@/api/client";
import { z } from "zod";

export function callNext(doctorId: string) {
  return apiRequest(
    { method: "POST", url: `/doctors/${doctorId}/next` },
    z.object({ ok: z.literal(true), appointmentId: z.string().nullable() }),
  );
}

export function sendDelay(doctorId: string, minutes: number) {
  return apiRequest({ method: "POST", url: `/doctors/${doctorId}/delay`, data: { minutes } }, z.object({ sent: z.number() }));
}
