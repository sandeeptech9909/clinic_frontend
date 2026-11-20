import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

const receptionistSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["receptionist", "collector"]).catch("receptionist"),
});

export type Receptionist = z.infer<typeof receptionistSchema>;

export const receptionistsQuery = queryOptions({
  queryKey: ["receptionists"],
  queryFn: () => apiRequest({ url: "/staff" }, z.object({ staff: z.array(receptionistSchema) })),
});

export function createReceptionist(input: { name: string; email: string; password: string; role?: "receptionist" | "collector" }) {
  return apiRequest({ url: "/staff", method: "POST", data: input }, receptionistSchema);
}

/** Owner only: a new temporary password for a doctor or receptionist who forgot theirs. */
export function resetStaffLogin(staffId: string) {
  return apiRequest(
    { url: `/staff/${staffId}/reset-login`, method: "POST" },
    z.object({ ok: z.literal(true), email: z.string(), temporaryPassword: z.string(), emailed: z.boolean() }),
  );
}
