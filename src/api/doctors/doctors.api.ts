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
  payoutSharePercent: z.number().nullable().optional().catch(null),
  labCounter: z.enum(["visit", "home"]).nullable().optional().catch(null),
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

/** True when the doctor has at least one schedule row for this calendar day's weekday. */
export function doctorHasHoursOnDate(doctor: Doctor, isoDate: string): boolean {
  if (!isoDate) return false;
  const [year, month, day] = isoDate.split("-").map(Number);
  const weekday = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)).getUTCDay();
  return doctor.schedules.some((row) => row.weekday === weekday);
}

/** Doctor OPD windows for a calendar date (minutes from midnight). */
export function doctorShiftRangesOnDate(
  doctor: Doctor,
  isoDate: string,
): Array<{ startMin: number; endMin: number; startTime: string; endTime: string }> {
  if (!isoDate) return [];
  const [year, month, day] = isoDate.split("-").map(Number);
  const weekday = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)).getUTCDay();
  return doctor.schedules
    .filter((row) => row.weekday === weekday)
    .map((row) => {
      const [sh, sm] = row.startTime.slice(0, 5).split(":").map(Number);
      const [eh, em] = row.endTime.slice(0, 5).split(":").map(Number);
      return {
        startTime: row.startTime.slice(0, 5),
        endTime: row.endTime.slice(0, 5),
        startMin: (sh ?? 0) * 60 + (sm ?? 0),
        endMin: (eh ?? 0) * 60 + (em ?? 0),
      };
    })
    .filter((row) => row.endMin > row.startMin)
    .sort((a, b) => a.startMin - b.startMin);
}

/** Active doctors who are not on leave and have OPD hours for the visit date. */
export function doctorsAvailableOnDate(doctors: Doctor[], isoDate: string): Doctor[] {
  return doctors.filter(
    (doctor) =>
      doctor.isActive && !isDoctorOnLeave(doctor, isoDate) && doctorHasHoursOnDate(doctor, isoDate),
  );
}

/** Active doctors who are on leave for the given visit date. */
export function doctorsOnLeaveOnDate(doctors: Doctor[], isoDate: string): Doctor[] {
  return doctors.filter((doctor) => doctor.isActive && isDoctorOnLeave(doctor, isoDate));
}

/**
 * Walk-in desk list: active, not on leave, has weekly hours — onDuty is not required
 * (desk can still issue while OPD is open or while tokens remain after hours).
 */
export function doctorsForWalkInOnDate(doctors: Doctor[], isoDate: string): Doctor[] {
  return doctorsAvailableOnDate(doctors, isoDate);
}

/**
 * Same-day desk when duty flag matters (e.g. patient-facing). Walk-in uses doctorsForWalkInOnDate.
 */
export function doctorsBookableOnDate(doctors: Doctor[], isoDate: string): Doctor[] {
  return doctorsAvailableOnDate(doctors, isoDate).filter((doctor) => doctor.onDuty !== false);
}

/** True when clinic-local clock is inside one of the doctor's OPD shifts for that date. */
export function isDoctorInOpdNow(
  doctor: Doctor,
  isoDate: string,
  nowMinutes: number,
): boolean {
  return doctorShiftRangesOnDate(doctor, isoDate).some(
    (shift) => nowMinutes >= shift.startMin && nowMinutes < shift.endMin,
  );
}

/** The server reads the list with the page; null when the answer is not a doctors list. */
export function parseDoctors(body: unknown): Doctor[] | null {
  const parsed = z.array(doctorSchema).safeParse(body);
  return parsed.success ? parsed.data : null;
}

export const doctorsQuery = queryOptions({
  queryKey: ["doctors"],
  queryFn: () => apiRequest({ url: "/doctors" }, z.array(doctorSchema)),
});

export function createDoctor(input: {
  name: string;
  /** The doctor's own login email. Left out when the owner adds themself (`self`). */
  email?: string | null;
  /** The owner is this doctor: no new login, the owner's own login opens the doctor's screen. */
  self?: boolean;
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
        ...(input.self ? { self: true } : { email: input.email }),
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
      // Null when the owner added themself: no new login, so no password.
      temporaryPassword: z.string().min(1).nullable(),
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
    payoutSharePercent?: number | null;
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

export function addLeave(doctorId: string, leaveDate: string, reason: string | null = "Leave") {
  return apiRequest(
    {
      method: "POST",
      url: `/doctors/${doctorId}/leaves`,
      data: { leaveDate, reason: reason?.trim() || "Leave" },
    },
    z.object({ sent: z.number() }),
  );
}

/** Leave on several days in one go; days already on leave are skipped. */
export function addLeaves(doctorId: string, leaveDates: string[], reason: string | null = "Leave") {
  return apiRequest(
    {
      method: "POST",
      url: `/doctors/${doctorId}/leaves/batch`,
      data: { leaveDates, reason: reason?.trim() || "Leave" },
    },
    z.object({ sent: z.number(), added: z.number(), skipped: z.number(), inClinic: z.number().optional() }),
  );
}

const leaveImpactSchema = z.object({
  today: z.string(),
  days: z.array(
    z.object({
      date: z.string(),
      visits: z.array(z.object({ id: z.string(), tokenNo: z.number(), patientName: z.string(), status: z.string() })),
    }),
  ),
  takers: z.array(z.object({ id: z.string(), name: z.string(), free: z.number() })),
});
export type LeaveImpact = z.infer<typeof leaveImpactSchema>;

/** The open visits on the days picked for leave, and who could take today's patients. */
export function getLeaveImpact(doctorId: string, leaveDates: string[]) {
  return apiRequest(
    { method: "GET", url: `/doctors/${doctorId}/leaves/impact`, params: { dates: leaveDates.join(",") } },
    leaveImpactSchema,
  );
}

/** Every open visit of this doctor today moves to another doctor (each patient gets the new token). */
export function handoffDoctorToday(doctorId: string, targetDoctorId: string) {
  return apiRequest(
    { method: "POST", url: `/doctors/${doctorId}/today/handoff`, data: { targetDoctorId } },
    z.object({
      ok: z.literal(true),
      moved: z.number(),
      targetDoctorName: z.string(),
      left: z.array(z.object({ tokenNo: z.number(), patientName: z.string(), reason: z.string() })),
    }),
  );
}

export function deleteLeave(doctorId: string, leaveDate: string) {
  return apiRequest({ method: "DELETE", url: `/doctors/${doctorId}/leaves/${leaveDate}` }, okSchema);
}

export function deleteDoctor(doctorId: string) {
  return apiRequest({ method: "DELETE", url: `/doctors/${doctorId}` }, okSchema);
}
