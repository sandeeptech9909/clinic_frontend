import type { ClinicWhatsAppTemplateRow } from "@/api/settings/settings.api";

export type TemplateTone = "success" | "warning" | "destructive" | "muted";

export type TemplateStatusInfo = {
  label: string;
  tone: TemplateTone;
  /** True only when Meta has approved the template ("Registered"). */
  registered: boolean;
};

/** Human labels for the raw Meta status the API returns. */
export function templateStatusInfo(status: string): TemplateStatusInfo {
  switch (status) {
    case "APPROVED":
      return { label: "Registered", tone: "success", registered: true };
    case "PENDING":
    case "IN_APPEAL":
      return { label: "In Meta review", tone: "warning", registered: false };
    case "NOT_SUBMITTED":
      return { label: "Not submitted", tone: "muted", registered: false };
    case "REJECTED":
      return { label: "Rejected by Meta", tone: "destructive", registered: false };
    case "PAUSED":
      return { label: "Paused by Meta", tone: "destructive", registered: false };
    case "DISABLED":
      return { label: "Disabled by Meta", tone: "destructive", registered: false };
    case "NOT_CONNECTED":
      return { label: "Status unavailable", tone: "muted", registered: false };
    default:
      return { label: status.replaceAll("_", " ").toLowerCase(), tone: "muted", registered: false };
  }
}

export const TEMPLATE_TONE_PILL: Record<TemplateTone, string> = {
  success: "bg-success/15 text-success",
  warning: "bg-warning/15 text-warning",
  destructive: "bg-destructive/15 text-destructive",
  muted: "bg-muted text-muted-foreground",
};

/** Legacy Meta names that mean the same message as a current catalog name. */
const LEGACY_NAMES: Record<string, string> = {
  booking_confirmation: "visit_booked",
  booking_confirmation_v2: "visit_booked",
  opd_booking_confirmed: "visit_booked",
  visit_confirmed: "visit_booked",
  reminder_morning: "reminder_today",
  reminder_morning_v2: "reminder_today",
  visit_reminder_today: "reminder_today",
  reminder_evening: "reminder_tomorrow",
  reminder_evening_v2: "reminder_tomorrow",
  visit_reminder_tomorrow: "reminder_tomorrow",
  delay_notice: "delay_update",
  delay_notice_v2: "delay_update",
  chamber_handoff: "chamber_refer",
  chamber_handoff_v2: "chamber_refer",
};

/** Finds the row for a template name, following legacy aliases. */
export function findTemplateRow(
  rows: ClinicWhatsAppTemplateRow[] | undefined,
  name: string,
): ClinicWhatsAppTemplateRow | undefined {
  if (!rows) return undefined;
  const wanted = LEGACY_NAMES[name] ?? name;
  return rows.find((row) => row.name === wanted || row.name === name);
}

const BOOKING_NAMES = ["visit_booked", "visit_confirmed", "booking_confirmation_v2", "opd_booking_confirmed"];

/** The must-have booking confirmation (ticket) template row. */
export function findBookingTemplateRow(
  rows: ClinicWhatsAppTemplateRow[] | undefined,
): ClinicWhatsAppTemplateRow | undefined {
  if (!rows) return undefined;
  for (const name of BOOKING_NAMES) {
    const hit = rows.find((row) => row.name === name);
    if (hit) return hit;
  }
  return rows.find(
    (row) =>
      row.name.includes("booked") ||
      row.name.includes("confirmed") ||
      row.name.includes("booking_confirmation") ||
      (row.group === "booking" && row.mustHave && !row.name.includes("cancel")),
  );
}
