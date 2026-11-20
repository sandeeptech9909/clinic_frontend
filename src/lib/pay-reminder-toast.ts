import { toast } from "@/components/ui/toaster";

type PayReminderResult = {
  alreadySent: boolean;
  delivery?: "sent" | "queued" | "failed";
  failReason?: string | null;
};

function failMessage(failReason?: string | null) {
  if (failReason?.includes("132001") || /template/i.test(failReason ?? "")) {
    return `WhatsApp could not send the pay reminder — Meta may still be reviewing visit_payment_due. ${failReason ?? ""}`.trim();
  }
  return failReason || "WhatsApp could not send the pay reminder. Check Messages.";
}

/** Desk toast after POST /remind-payment — honest about Meta delivery. */
export function toastPayReminderResult(result: PayReminderResult, patientName?: string) {
  const who = patientName ? ` to ${patientName}` : "";
  if (result.alreadySent) {
    if (result.delivery === "failed") {
      toast.error(failMessage(result.failReason));
      return;
    }
    toast.success(patientName ? `${patientName} already got a pay reminder.` : "Pay reminder was already sent.");
    return;
  }
  if (result.delivery === "failed") {
    toast.error(failMessage(result.failReason));
    return;
  }
  if (result.delivery === "queued") {
    toast.success(`Pay reminder queued${who} — it will go out shortly.`);
    return;
  }
  toast.success(patientName ? `Pay reminder sent${who} on WhatsApp.` : "Pay reminder sent on WhatsApp.");
}
