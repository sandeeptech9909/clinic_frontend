import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

const healthSchema = z.object({
  ok: z.boolean(),
  service: z.literal("clinic-queue-api"),
  checkedAt: z.iso.datetime(),
  databaseConfigured: z.boolean(),
  queueConfigured: z.boolean().optional(),
});

export const healthQuery = queryOptions({
  queryKey: ["system", "health"] as const,
  queryFn: () => apiRequest({ url: "/health" }, healthSchema),
  staleTime: 10_000,
});
