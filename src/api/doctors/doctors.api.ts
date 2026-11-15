import { apiRequest } from "@/api/client";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

const scheduleSchema = z.object({
  id: z.string(),
  doctorId: z.string().optional(),
  weekday: z.number(),
  startTime: z.string(),
  endTime: z.string(),
  maxTokens: z.number(),
});

const doctorSchema = z.object({
  id: z.string(),
  name: z.string(),
  specialty: z.string().nullable(),
  avgConsultMinutes: z.number(),
  isActive: z.boolean(),
  /** Off duty: patients cannot book this doctor on WhatsApp or the QR page. */
  onDuty: z.boolean().catch(true).default(true),
  staffId: z.string().nullable(),
  whatsappPhone: z.string().nullable().optional(),
  qualification: z.string().nullable().optional(),
  experienceYears: z.number().nullable().optional(),
  registrationNumber: z.string().nullable().optional(),
  consultationFee: z.number().nullable().optional(),
  followUpFee: z.number().nullable().optional(),
  roomNumber: z.string().nullable().optional(),
  bio: z.string().nullable().optional(),
  photoUrl: z.string().nullable().optional(),
  schedules: z.array(scheduleSchema),
  leaves: z.array(
    z.object({
      id: z.string(),
      doctorId: z.string(),
      leaveDate: z.string(),
      reason: z.string().nullable(),
    }),
  ),
});

const okSchema = z.object({ ok: z.literal(true) });

export type Doctor = z.infer<typeof doctorSchema>;

/** True when the doctor has a leave row for this ISO date (YYYY-MM-DD). */
export function isDoctorOnLeave(doctor: Doctor, isoDate: string): boolean {
  if (!isoDate) return false;
  const day = isoDate.slice(0, 10);
  return doctor.leaves.some((leave) => leave.leaveDate.slice(0, 10) === day);
}

/** Active doctors who are not on leave for the given visit date. */
export function doctorsAvailableOnDate(doctors: Doctor[], isoDate: string): Doctor[] {
  return doctors.filter((doctor) => doctor.isActive && !isDoctorOnLeave(doctor, isoDate));
}

/** Active doctors who are on leave for the given visit date. */
export function doctorsOnLeaveOnDate(doctors: Doctor[], isoDate: string): Doctor[] {
  return doctors.filter((doctor) => doctor.isActive && isDoctorOnLeave(doctor, isoDate));
}

export const doctorsQuery = queryOptions({
  queryKey: ["doctors"],
  queryFn: () => apiRequest({ url: "/doctors" }, z.array(doctorSchema)),
});

export function createDoctor(input: {
  name: string;
  email: string;
  specialty?: string | null;
  avgConsultMinutes?: number;
  whatsappPhone?: string | null;
  qualification?: string | null;
  experienceYears?: number | null;
  registrationNumber?: string | null;
  consultationFee?: number | null;
  followUpFee?: number | null;
  roomNumber?: string | null;
  bio?: string | null;
  photoUrl?: string | null;
}) {
  return apiRequest(
    {
      method: "POST",
      url: "/doctors",
      data: {
        name: input.name,
        email: input.email,
        specialty: input.specialty ?? null,
        avgConsultMinutes: input.avgConsultMinutes ?? 8,
        whatsappPhone: input.whatsappPhone ?? null,
        qualification: input.qualification ?? null,
        experienceYears: input.experienceYears ?? null,
        registrationNumber: input.registrationNumber ?? null,
        consultationFee: input.consultationFee ?? null,
        followUpFee: input.followUpFee ?? null,
        roomNumber: input.roomNumber ?? null,
        bio: input.bio ?? null,
        photoUrl: input.photoUrl ?? null,
      },
    },
    z.object({
      id: z.string(),
      loginEmail: z.string(),
      passwordSent: z.boolean(),
      temporaryPassword: z.string().min(1),
    }),
  );
}

export function updateDoctor(
  doctorId: string,
  input: {
    name: string;
    specialty: string | null;
    avgConsultMinutes: number;
    isActive: boolean;
    whatsappPhone?: string | null;
    qualification?: string | null;
    experienceYears?: number | null;
    registrationNumber?: string | null;
    consultationFee?: number | null;
    followUpFee?: number | null;
    roomNumber?: string | null;
    bio?: string | null;
    photoUrl?: string | null;
  },
) {
  return apiRequest(
    {
      method: "PATCH",
      url: `/doctors/${doctorId}`,
      data: input,
    },
    okSchema,
  );
}

export function enforcePlanSeats(keepActiveIds: string[]) {
  return apiRequest(
    {
      method: "POST",
      url: "/doctors/enforce-plan-seats",
      data: { keepActiveIds },
    },
    z.object({
      ok: z.literal(true),
      activeCount: z.number(),
      maxDoctors: z.number(),
      plan: z.string(),
      compliance: z
        .object({
          plan: z.string(),
          whatsappChannelType: z.enum(["shared", "dedicated"]),
          clearedDedicatedWhatsApp: z.boolean(),
          clearedGoogleReview: z.boolean(),
          clearedDoctorLines: z.number(),
          activeDoctors: z.number(),
          maxDoctors: z.number(),
          seatsExceeded: z.boolean(),
        })
        .optional(),
    }),
  );
}

const uploadResponseSchema = z.object({
  url: z.string(),
  key: z.string(),
  ok: z.literal(true),
});

export function uploadDoctorPhoto(doctorId: string, data: string, mimeType?: string) {
  return apiRequest(
    {
      method: "POST",
      url: `/doctors/${doctorId}/photo`,
      data: { data, mimeType },
    },
    uploadResponseSchema,
  );
}

export function setDoctorDuty(doctorId: string, onDuty: boolean) {
  return apiRequest(
    { method: "PATCH", url: `/doctors/${doctorId}/duty`, data: { onDuty } },
    z.object({ ok: z.literal(true), onDuty: z.boolean() }),
  );
}

export function saveSchedule(
  doctorId: string,
  rows: Array<{ weekday: number; startTime: string; endTime: string; maxTokens: number }>,
) {
  return apiRequest({ method: "PUT", url: `/doctors/${doctorId}/schedules`, data: { rows } }, okSchema);
}

export function addLeave(doctorId: string, leaveDate: string) {
  return apiRequest(
    { method: "POST", url: `/doctors/${doctorId}/leaves`, data: { leaveDate, reason: "Leave" } },
    z.object({ sent: z.number() }),
  );
}

export function deleteLeave(doctorId: string, leaveDate: string) {
  return apiRequest({ method: "DELETE", url: `/doctors/${doctorId}/leaves/${leaveDate}` }, okSchema);
}

export function deleteDoctor(doctorId: string) {
  return apiRequest({ method: "DELETE", url: `/doctors/${doctorId}` }, okSchema);
}
