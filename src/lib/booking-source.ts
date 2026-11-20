/**
 * Where a visit was booked, as the desk says it. "web" covers both the desk's own Book button and
 * the patient's booking page; `online` tells them apart.
 */
export function bookingSourceLabel(source: string | null | undefined, online?: boolean | null) {
  if (source === "whatsapp") return "WhatsApp";
  if (source === "walkin") return "Walk-in";
  if (source === "web") return online ? "Online" : "Desk";
  return source || null;
}
