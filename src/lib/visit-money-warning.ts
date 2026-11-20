/** Shared desk warning when closing a visit that already took money. */

export type VisitMoneyHint = {
  advancePaidInr?: number | null;
  consultationFee?: number | null;
  paymentStatus?: string | null;
  paymentMode?: string | null;
  paymentSource?: "razorpay" | "desk" | null;
  paidOnline?: boolean | null;
};

export function onlineMoneyOnVisit(visit: VisitMoneyHint) {
  const advance = visit.advancePaidInr ?? 0;
  const online = visit.paidOnline === true || visit.paymentSource === "razorpay";
  if (advance > 0) return { kind: "advance" as const, amount: advance };
  if (online && visit.paymentStatus === "paid" && (visit.consultationFee ?? 0) > 0) {
    return { kind: "online" as const, amount: visit.consultationFee ?? 0 };
  }
  return null;
}

export function deskPaidOnVisit(visit: VisitMoneyHint) {
  if (visit.paymentStatus !== "paid") return false;
  if (visit.paidOnline || visit.paymentSource === "razorpay") return false;
  return (visit.consultationFee ?? 0) > 0;
}
