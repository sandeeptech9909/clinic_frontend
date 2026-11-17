import { apiRequest } from "@/api/client";
import { cardSchema, cardsFromUnknown } from "@/api/queue/queue.api";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

export const dashboardDoctorSchema = z.object({
  id: z.string(),
  name: z.string(),
  specialty: z.string().nullable().optional(),
  avgConsultMinutes: z.number().optional().default(8).catch(8),
  roomNumber: z.string().nullable().optional(),
  qualification: z.string().nullable().optional(),
  experienceYears: z.number().nullable().optional().catch(null),
  photoUrl: z.string().nullable().optional(),
});

export const dashboardLaneSchema = z.object({
  doctor: dashboardDoctorSchema,
  delayMinutes: z.number().catch(0),
  paused: z.object({ since: z.string(), note: z.string().nullable() }).nullable().catch(null),
  nowServing: cardSchema.nullable().catch(null),
  waiting: z.unknown().transform(cardsFromUnknown),
  done: z.unknown().transform(cardsFromUnknown),
  patientsCheckedTotal: z.number().catch(0),
});

const servingRowSchema = z.object({
  doctor: dashboardDoctorSchema,
  card: cardSchema,
});

function servingFromUnknown(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = servingRowSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

function lanesFromUnknown(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = dashboardLaneSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

export const dashboardOverviewSchema = z.object({
  date: z.string(),
  summary: z.object({
    waiting: z.number().catch(0),
    serving: z.number().catch(0),
    done: z.number().catch(0),
    delayedLanes: z.number().catch(0),
    whatsappWaiting: z.number().catch(0),
    walkinWaiting: z.number().catch(0),
    webWaiting: z.number().catch(0),
    totalToday: z.number().catch(0),
    completionRate: z.number().catch(0),
    avgConsultMinutes: z.number().catch(8),
    patientsCheckedTotal: z.number().catch(0),
  }),
  serving: z.unknown().transform(servingFromUnknown),
  nextUp: z.unknown().transform(servingFromUnknown),
  lanes: z.unknown().transform(lanesFromUnknown),
});

export type DashboardOverview = z.infer<typeof dashboardOverviewSchema>;
export type DashboardDoctor = z.infer<typeof dashboardDoctorSchema>;
export type DashboardLane = z.infer<typeof dashboardLaneSchema>;

export function dashboardOverviewQuery(date?: string) {
  return queryOptions({
    queryKey: ["dashboard-overview", date ?? ""],
    queryFn: () =>
      apiRequest(
        { url: "/dashboard/overview", params: date ? { date } : undefined },
        dashboardOverviewSchema,
      ),
    // The board must not reuse a minute-old snapshot after patients are marked done.
    // Fresh until the clinic's data changes: the sync check refetches it then (see useClinicSync).
    staleTime: 5 * 60_000,
    // A slow safety net in case a change was missed while offline.
    refetchInterval: 5 * 60_000,
    refetchIntervalInBackground: false,
  });
}
