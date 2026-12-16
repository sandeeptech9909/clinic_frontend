import type { ChatMessage } from "@/api/messages/messages.api";

export type Chat = {
  key: string;
  /** Null for a message with no phone on record; such a chat cannot be answered. */
  thread: string | null;
  name: string;
  phone: string | null;
  tokenNo: number | null;
  messages: ChatMessage[];
  last: ChatMessage;
  failed: number;
  /** The patient wrote in the last 24 hours, so WhatsApp allows a typed reply. */
  canReply: boolean;
  /** The patient asked for a person, or sent something the bot cannot read, and nobody at the desk has answered yet. */
  needsReply: boolean;
  /** The AI add-on's label on the patient's latest unanswered message. */
  label: { category: string; urgent: boolean; summary: string | null } | null;
  urgent: boolean;
};

/** What the AI label is called on screen. */
export const TRIAGE_LABEL: Record<string, string> = {
  urgent: "Urgent",
  appointment: "Appointment",
  report: "Report",
  billing: "Billing",
  medical: "Health question",
  complaint: "Complaint",
  thanks: "Thanks",
  other: "Other",
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Patient words that mean "a person, please". The bot answers them, but the desk still has to. */
const ASKS_FOR_PERSON = /^(talk to the clinic|ask the clinic|help|क्लिनिक से बात करें|ક્લિનિક સાથે વાત|\[(voice note|photo|video|document|location|sticker|contact card|unsupported message)\])$/i;

export function isInbound(message: ChatMessage) {
  return message.direction === "inbound" || message.direction === "in";
}

/** One chat per patient phone, newest activity first. Messages inside a chat run oldest first. */
export function groupChats(messages: ChatMessage[], now = Date.now()): Chat[] {
  const byKey = new Map<string, ChatMessage[]>();
  for (const message of messages) {
    const key = message.thread ?? `single-${message.id}`;
    const list = byKey.get(key) ?? [];
    list.push(message);
    byKey.set(key, list);
  }
  const chats: Chat[] = [];
  for (const [key, list] of byKey) {
    const sorted = [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const last = sorted[sorted.length - 1]!;
    const named = [...sorted].reverse().find((message) => message.patientName);
    const withToken = [...sorted].reverse().find((message) => message.tokenNo != null);
    let lastInboundIndex = -1;
    sorted.forEach((message, index) => {
      if (isInbound(message)) lastInboundIndex = index;
    });
    const lastInbound = lastInboundIndex >= 0 ? sorted[lastInboundIndex] : undefined;
    const deskAfter = sorted.slice(lastInboundIndex + 1).some((message) => message.author === "desk");
    const canReply = Boolean(key && !key.startsWith("single-") && lastInbound && now - new Date(lastInbound.createdAt).getTime() < DAY_MS);
    const askedForPerson = sorted
      .slice(0, lastInboundIndex + 1)
      .filter(isInbound)
      .slice(-3)
      .some((message) => ASKS_FOR_PERSON.test(message.text.trim()));
    // The label of the newest patient message nobody at the desk has answered.
    const labelled = deskAfter ? undefined : [...sorted.slice(0, lastInboundIndex + 1)].reverse().find((message) => isInbound(message) && message.triage);
    const label = labelled?.triage ? { category: labelled.triage.category, urgent: labelled.triage.urgent, summary: labelled.triage.summary } : null;
    chats.push({
      key,
      thread: key.startsWith("single-") ? null : key,
      // A number that is not a patient yet is called that; its masked digits show under the name.
      name: named?.patientName ?? "New number",
      phone: last.to ?? null,
      tokenNo: withToken?.tokenNo ?? null,
      messages: sorted,
      last,
      failed: sorted.filter((message) => message.status === "failed").length,
      canReply,
      needsReply: canReply && !deskAfter && (askedForPerson || Boolean(label)),
      label,
      urgent: Boolean(label?.urgent) && !deskAfter,
    });
  }
  // Urgent chats nobody has answered come first; the rest by newest activity.
  return chats.sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.last.createdAt.localeCompare(a.last.createdAt));
}

export const TEMPLATE_LABELS: Record<string, string> = {
  visit_booked: "Booking confirmation",
  turn_alert: "Turn alert",
  reminder_today: "Today's reminder",
  reminder_tomorrow: "Tomorrow's reminder",
  your_turn: "Your turn",
  booking_cancelled: "Visit cancelled",
  delay_update: "Doctor delay",
  leave_notice: "Doctor on leave",
  chamber_refer: "Room change",
  prescription_summary: "Prescription",
  visit_payment_due: "Pay reminder",
  payment_receipt: "Payment receipt",
  nps_feedback: "Feedback request",
  follow_up_recall: "Follow-up recall",
  no_show_rebook: "Missed visit",
  refill_reminder: "Medicine refill",
  chronic_recall: "Check-up reminder",
  doctor_brief: "Doctor's morning brief",
  walkin_token: "Queue number",
  turn_reminder: "Turn reminder",
  queue_paused: "Queue paused",
  booking_otp: "Booking code",
  booking_code: "Booking code",
  prescription_update: "Prescription update",
  visit_summary: "Visit summary",
  medicine_dose_reminder: "Medicine reminder",
  chamber_handoff: "Room change",
  delay_notice: "Doctor delay",
  lab_report_ready: "Lab report ready",
};

/** Who sent an outgoing message, in the desk's words. */
export function authorLabel(message: ChatMessage) {
  if (message.author === "desk") return "Clinic desk";
  if (message.author === "bot") return "Booking assistant";
  const name = (message.template ?? "").replace(/_pro$/, "").replace(/_v\d+$/, "");
  const label = TEMPLATE_LABELS[name] ?? name.replaceAll("_", " ");
  return label ? label[0]!.toUpperCase() + label.slice(1) : "Automatic message";
}

export function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "#";
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "")).toUpperCase();
}

/** Median of completed patient-to-staff exchanges in the loaded history. Ignore bot replies. */
export function medianReply(chats: Chat[]) {
  const times: number[] = [];
  for (const chat of chats) {
    let start: number | undefined;
    for (const message of chat.messages) {
      const at = Date.parse(message.createdAt);
      if (!Number.isFinite(at)) continue;
      if (isInbound(message)) start ??= at;
      if (start != null && message.author === "desk" && ["read","sent","delivered"].includes(message.status)) {
        if (at >= start) times.push(at - start);
        start = undefined;
      }
    }
  }
  if (!times.length) return "–";
  times.sort((a,b) => a-b);
  const middle = (times[Math.floor(times.length/2)]! + times[Math.floor((times.length-1)/2)]!) / 120000;
  return middle < 1 ? "<1 min" : middle >= 60 ? Math.round(middle/60)+" hr" : Math.round(middle)+" min";
}
