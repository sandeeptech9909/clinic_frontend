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
  /** Sent back with the next question, which the API then answers only when something changed. */
  stamp: z.string().optional(),
});
export type SyncVersions = z.infer<typeof syncSchema>;

/** The API holds the question for up to 50 seconds, so it needs longer than other calls. */
const HELD_TIMEOUT_MS = 65_000;
/** After an answer the next question goes out at once. */
const NEXT_MS = 1_000;
/** When the API cannot be reached, or is an older one that answers at once. */
const RETRY_MS = 5_000;

export const syncQuery = queryOptions({
  queryKey: ["sync"],
  queryFn: ({ client, signal }) =>
    apiRequest({ url: "/sync", params: { since: client.getQueryData<SyncVersions>(["sync"])?.stamp }, timeout: HELD_TIMEOUT_MS, signal }, syncSchema),
  staleTime: 0,
  refetchInterval: (query) => (query.state.data?.stamp && !query.state.error ? NEXT_MS : RETRY_MS),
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
