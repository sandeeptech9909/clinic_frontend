import type { QueueCard } from "@/api/queue/queue.api";

const clockOf = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

/** What a waiting patient has been told about their turn, and what they said back. */
export function turnStatus(card: QueueCard): { text: string; tone: string } | null {
  if (card.status === "arrived") return { text: "At the clinic", tone: "text-success" };
  if (card.patientReply === "on_way") return { text: "On the way", tone: "text-success" };
  if (card.patientReply === "late") return { text: "Running late", tone: "text-warning" };
  if (card.hasWhatsApp === false) return { text: "No WhatsApp · call", tone: "text-warning" };
  if (card.remindedAt) return { text: `Asked to come ${clockOf(card.remindedAt)}`, tone: "text-primary" };
  if (card.alertedAt) return { text: `Alerted ${clockOf(card.alertedAt)}`, tone: "text-muted-foreground" };
  return null;
}

/** Remind is offered while the patient is still away and has WhatsApp, until they are asked once. */
export function canRemind(card: QueueCard) {
  return card.status === "booked" && card.hasWhatsApp !== false && !card.remindedAt && card.patientReply !== "on_way";
}
