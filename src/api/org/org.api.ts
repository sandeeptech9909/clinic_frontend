import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

const branchSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  kind: z.enum(["clinic", "lab", "dental_lab"]),
  orgPrimary: z.boolean(),
  orgFrozen: z.boolean(),
  isActive: z.boolean(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
});

const branchesSchema = z.object({
  orgId: z.string(),
  maxBranches: z.number(),
  plan: z.enum(["solo", "starter", "pro", "enterprise"]),
  activeClinicId: z.string(),
  canAdd: z.boolean(),
  branches: z.array(branchSchema),
});

export type OrgBranch = z.infer<typeof branchSchema>;
export type OrgBranches = z.infer<typeof branchesSchema>;

export function orgBranchesQuery(enabled = true) {
  return queryOptions({
    queryKey: ["org-branches"],
    queryFn: () => apiRequest({ url: "/org/branches" }, branchesSchema),
    enabled,
    staleTime: 30_000,
  });
}

export function createOrgBranch(body: { name: string; slug?: string; phone: string; address?: string | null }) {
  return apiRequest(
    { method: "POST", url: "/org/branches", data: body },
    z.object({
      branch: branchSchema,
      session: z.unknown(),
    }),
  );
}

export function switchOrgBranch(clinicId: string) {
  return apiRequest({ method: "POST", url: "/org/switch", data: { clinicId } }, z.unknown());
}

export function retireOrgBranch(clinicId: string) {
  return apiRequest(
    { method: "POST", url: `/org/branches/${clinicId}/retire`, data: {} },
    z.object({ ok: z.literal(true), clinicId: z.string() }),
  );
}

const orgMoneySchema = z.object({
  orgId: z.string(),
  from: z.string(),
  to: z.string(),
  branchCount: z.number(),
  totals: z.object({
    visits: z.number(),
    collected: z.number(),
    pendingAmount: z.number(),
    pendingCount: z.number(),
  }),
  branches: z.array(
    z.object({
      clinicId: z.string(),
      name: z.string(),
      orgPrimary: z.boolean(),
      visits: z.number(),
      collected: z.number(),
      pendingAmount: z.number(),
      pendingCount: z.number(),
      paymentModes: z.object({
        cash: z.number(),
        upi: z.number(),
        card: z.number(),
        other: z.number(),
      }),
    }),
  ),
});

export type OrgMoneySummary = z.infer<typeof orgMoneySchema>;

export function orgMoneyQuery(from: string, to: string, enabled: boolean) {
  return queryOptions({
    queryKey: ["org-money", from, to],
    queryFn: () => apiRequest({ url: "/org/money", params: { from, to } }, orgMoneySchema),
    enabled,
    staleTime: 30_000,
  });
}
