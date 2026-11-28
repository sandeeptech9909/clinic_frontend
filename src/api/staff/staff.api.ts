import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

export const ID_PROOF_LABEL = { aadhaar: "Aadhaar", pan: "PAN", voter: "Voter ID", driving: "Driving licence" } as const;
export type IdProofType = keyof typeof ID_PROOF_LABEL;

const staffProfileSchema = z.object({
  mobile: z.string(),
  altContactName: z.string().nullable(),
  altContactPhone: z.string().nullable(),
  dob: z.string().nullable(),
  gender: z.enum(["female", "male", "other"]).nullable(),
  location: z.object({ addressLine: z.string(), city: z.string(), state: z.string(), pincode: z.string(), address: z.string() }).nullable(),
  joinedOn: z.string(),
  idProofType: z.enum(["aadhaar", "pan", "voter", "driving"]).nullable(),
  /** Aadhaar comes back masked ("XXXX XXXX 1234"). */
  idProofNumber: z.string().nullable(),
  shift: z.string().nullable(),
  shiftStart: z.string().nullable().optional(),
  shiftEnd: z.string().nullable().optional(),
  workDays: z.array(z.number()).nullable().optional(),
  salary: z.number().nullable(),
  photoUrl: z.string().nullable(),
});
export type StaffProfile = z.infer<typeof staffProfileSchema>;

/** What the owner types; the API checks and tidies it. */
export type StaffProfileInput = {
  mobile: string;
  altContactName?: string | null;
  altContactPhone?: string | null;
  dob?: string | null;
  gender?: "female" | "male" | "other" | null;
  location?: { addressLine: string; city: string; state: string; pincode: string } | null;
  joinedOn: string;
  idProofType?: IdProofType | null;
  idProofNumber?: string | null;
  shift?: string | null;
  shiftStart?: string | null;
  shiftEnd?: string | null;
  workDays?: number[] | null;
  salary?: number | null;
};

const receptionistSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["receptionist", "collector"]).catch("receptionist"),
  profile: staffProfileSchema.nullable().optional(),
  createdAt: z.string().nullable().optional(),
});

export type Receptionist = z.infer<typeof receptionistSchema>;

export const receptionistsQuery = queryOptions({
  queryKey: ["receptionists"],
  queryFn: () => apiRequest({ url: "/staff" }, z.object({ staff: z.array(receptionistSchema) })),
});

export function createReceptionist(input: { name: string; email: string; password: string; role?: "receptionist" | "collector"; profile?: StaffProfileInput | null }) {
  return apiRequest({ url: "/staff", method: "POST", data: input }, receptionistSchema);
}

/** Owner only: a new temporary password for a doctor or receptionist who forgot theirs. */
export function resetStaffLogin(staffId: string) {
  return apiRequest(
    { url: `/staff/${staffId}/reset-login`, method: "POST" },
    z.object({ ok: z.literal(true), email: z.string(), temporaryPassword: z.string(), emailed: z.boolean() }),
  );
}

const accessLoginSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["receptionist", "doctor"]),
  doctorId: z.string().nullable(),
  /** True when the owner changed this login's pages; false while it uses the role's defaults. */
  custom: z.boolean(),
  permissions: z.array(z.string()),
  defaults: z.array(z.string()),
  /** A doctor running the clinic alone: the desk's pages are part of their defaults. */
  soloDesk: z.boolean().optional(),
});
export type AccessLogin = z.infer<typeof accessLoginSchema>;

/** The clinic's default pages for a role, ClinicTurn's own list, and whether the owner changed it. */
const roleAccessSchema = z.object({ role: z.enum(["receptionist", "doctor"]), permissions: z.array(z.string()), builtIn: z.array(z.string()), custom: z.boolean() });
export type RoleAccessRow = z.infer<typeof roleAccessSchema>;

/** Owner only: what every reception or every doctor login opens by default; null = ClinicTurn's list. */
export function setRoleAccess(role: "receptionist" | "doctor", permissions: string[] | null) {
  return apiRequest(
    { url: `/staff/role-access/${role}`, method: "PUT", data: { permissions } },
    z.object({ ok: z.literal(true), role: z.string(), custom: z.boolean(), permissions: z.array(z.string()) }),
  );
}

/** Owner only: every reception and doctor login with the pages it may open. */
export const staffAccessQuery = queryOptions({
  queryKey: ["staff-access"],
  queryFn: () =>
    apiRequest(
      { url: "/staff/access" },
      z.object({
        permissions: z.array(z.string()),
        logins: z.array(accessLoginSchema),
        roles: z.array(roleAccessSchema).catch([]),
      }),
    ),
});

/** Owner only: the pages a login may open; null goes back to the role's defaults. */
export function setStaffPermissions(staffId: string, permissions: string[] | null) {
  return apiRequest(
    { url: `/staff/${staffId}/permissions`, method: "PUT", data: { permissions } },
    z.object({ ok: z.literal(true), id: z.string(), custom: z.boolean(), permissions: z.array(z.string()) }),
  );
}

/** Owner only: change a reception login's name, email and details. */
export function updateReceptionist(staffId: string, input: { name: string; email: string; profile: StaffProfileInput }) {
  return apiRequest({ url: `/staff/${staffId}`, method: "PUT", data: input }, receptionistSchema.extend({ emailChanged: z.boolean() }));
}

/** Owner only: remove a reception login. It stops working at once. */
export function removeReceptionist(staffId: string) {
  return apiRequest({ url: `/staff/${staffId}`, method: "DELETE" }, z.object({ ok: z.literal(true) }));
}

/** Owner only: a reception login's photo, after their details are saved. */
export function uploadStaffPhoto(staffId: string, data: string, mimeType?: string) {
  return apiRequest({ url: `/staff/${staffId}/photo`, method: "POST", data: { data, mimeType } }, z.object({ url: z.string(), key: z.string(), ok: z.literal(true) }));
}
