import type { PrescriptionItem } from "@/api/queue/queue.api";

/**
 * Which medicines get WhatsApp dose reminders, and how many messages that is. The same rules as
 * the API's lib/dose-schedule.ts: a clear pattern ("1-0-1") and a known number of days, at most 30.
 */
export const DOSE_TIMES: Record<string, string> = { morning: "8 am", afternoon: "1:30 pm", evening: "6 pm", night: "9 pm" };
const MAX_DAYS = 30;

function slotsForPattern(pattern: string | null | undefined): string[] {
  const text = (pattern ?? "").replace(/\s+/g, "").replace(/[–—]/g, "-");
  if (!/^[\d½¼¾./]+(-[\d½¼¾./]+){2,3}$/.test(text)) return [];
  const parts = text.split("-");
  const keys = parts.length === 4 ? ["morning", "afternoon", "evening", "night"] : ["morning", "afternoon", "night"];
  return parts.flatMap((amount, index) => {
    const value = Number(amount.replace("½", "0.5").replace("¼", "0.25").replace("¾", "0.75"));
    const taken = Number.isNaN(value) ? amount !== "0" : value > 0;
    return taken ? [keys[index]!] : [];
  });
}

function courseDays(med: PrescriptionItem): number | null {
  if (med.days) return Math.min(med.days, MAX_DAYS);
  const match = med.duration.toLowerCase().match(/(\d{1,3})\s*(day|din|दिन|દિવસ|week|hafte|hafta|हफ्त|सप्ताह|અઠવાડિ|month|mahin|महीन|મહિન)/);
  if (!match) return null;
  const unit = match[2] ?? "";
  const perUnit = /week|haft|हफ्त|सप्ताह|અઠવાડિ/.test(unit) ? 7 : /month|mahin|महीन|મહિન/.test(unit) ? 30 : 1;
  return Math.min(Number(match[1]) * perUnit, MAX_DAYS);
}

export function dosePlan(medicines: PrescriptionItem[]) {
  const rows: Array<{ name: string; slots: string[]; days: number }> = [];
  const skipped: string[] = [];
  for (const med of medicines) {
    const name = med.medicineName.trim();
    if (!name) continue;
    const pattern = med.pattern && slotsForPattern(med.pattern).length ? med.pattern : (med.dosage.match(/[\d½¼¾.]+\s*-\s*[\d½¼¾.]+\s*-\s*[\d½¼¾.]+(\s*-\s*[\d½¼¾.]+)?/)?.[0] ?? null);
    const slots = slotsForPattern(pattern);
    const days = courseDays(med);
    if (!slots.length || !days) skipped.push(name);
    else rows.push({ name, slots, days });
  }
  const longest = Math.max(0, ...rows.map((row) => row.days));
  let messages = 0;
  for (let day = 0; day < longest; day += 1) {
    messages += new Set(rows.filter((row) => day < row.days).flatMap((row) => row.slots)).size;
  }
  const times = [...new Set(rows.flatMap((row) => row.slots))].sort((a, b) => Object.keys(DOSE_TIMES).indexOf(a) - Object.keys(DOSE_TIMES).indexOf(b));
  return { rows, skipped, messages, days: longest, times };
}
