import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

const receptionistSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.literal("receptionist"),
});

export type Receptionist = z.infer<typeof receptionistSchema>;

export const receptionistsQuery = queryOptions({
  queryKey: ["receptionists"],
  queryFn: () => apiRequest({ url: "/staff" }, z.object({ staff: z.array(receptionistSchema) })),
});

export function createReceptionist(input: { name: string; email: string; password: string }) {
  return apiRequest({ url: "/staff", method: "POST", data: input }, receptionistSchema);
}
