import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

export const SYNC_TOPICS = ["queue", "doctors", "messages", "inbox", "settings", "support"] as const;
export type SyncTopic = (typeof SYNC_TOPICS)[number];

const syncSchema = z.object({
  queue: z.number(),
  doctors: z.number(),
  messages: z.number(),
  inbox: z.number(),
  settings: z.number(),
  support: z.number(),
  epoch: z.number(),
});
export type SyncVersions = z.infer<typeof syncSchema>;

/** How often the desk asks "did anything change?". The answer is a few numbers. */
export const SYNC_INTERVAL_MS = 5_000;

export const syncQuery = queryOptions({
  queryKey: ["sync"],
  queryFn: () => apiRequest({ url: "/sync" }, syncSchema),
  staleTime: 0,
  refetchInterval: SYNC_INTERVAL_MS,
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: "always",
  retry: false,
});

/** The cached lists each topic feeds. When a topic moves, only these are fetched again. */
export const QUERIES_BY_TOPIC: Record<SyncTopic, readonly string[]> = {
  queue: ["queue", "appointments", "patients", "patient-detail", "patient-history", "dashboard-overview", "doctor-available-days", "report-summary"],
  doctors: ["doctors", "queue", "dashboard-overview", "doctor-available-days", "appointments"],
  messages: ["messages"],
  inbox: ["inbox"],
  settings: ["session", "receptionists", "clinic-credits", "booking-qr"],
  support: ["support-tickets"],
};
