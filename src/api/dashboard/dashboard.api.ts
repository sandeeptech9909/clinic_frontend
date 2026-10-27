import { apiRequest } from "@/api/client";
import { cardSchema } from "@/api/queue/queue.api";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

export const dashboardDoctorSchema = z.object({
  id: z.string(),
  name: z.string(),
  specialty: z.string().nullable().optional(),
  avgConsultMinutes: z.number().optional().default(8),
  roomNumber: z.string().nullable().optional(),
  qualification: z.string().nullable().optional(),
  experienceYears: z.number().nullable().optional(),
  photoUrl: z.string().nullable().optional(),
});

export const dashboardLaneSchema = z.object({
  doctor: dashboardDoctorSchema,
  delayMinutes: z.number(),
  nowServing: cardSchema.nullable(),
  waiting: z.array(cardSchema),
  done: z.array(cardSchema),
});

export const dashboardOverviewSchema = z.object({
  date: z.string(),
  summary: z.object({
    waiting: z.number(),
    serving: z.number(),
    done: z.number(),
    delayedLanes: z.number(),
    whatsappWaiting: z.number(),
    walkinWaiting: z.number(),
    webWaiting: z.number(),
    totalToday: z.number(),
    completionRate: z.number(),
    avgConsultMinutes: z.number(),
  }),
  serving: z.array(
    z.object({
      doctor: dashboardDoctorSchema,
      card: cardSchema,
    }),
  ),
  nextUp: z.array(
    z.object({
      doctor: dashboardDoctorSchema,
      card: cardSchema,
    }),
  ),
  lanes: z.array(dashboardLaneSchema),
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
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
  });
}
