import { toast } from "@/components/ui/toaster";

type ReceiptResult = {
  alreadySent: boolean;
  delivery?: "sent" | "queued" | "failed";
  failReason?: string | null;
};

function failMessage(failReason?: string | null) {
  if (failReason?.includes("132001") || /template/i.test(failReason ?? "")) {
    return `WhatsApp could not send the receipt — Meta may still be reviewing payment_receipt. ${failReason ?? ""}`.trim();
  }
  return failReason || "WhatsApp could not send the receipt. Check Messages.";
}

/** Desk toast after POST /send-receipt. */
export function toastReceiptResult(result: ReceiptResult, patientName?: string) {
  const who = patientName ? ` to ${patientName}` : "";
  if (result.alreadySent) {
    if (result.delivery === "failed") {
      toast.error(failMessage(result.failReason));
      return;
    }
    toast.success(patientName ? `${patientName} already got a receipt on WhatsApp.` : "Receipt was already sent.");
    return;
  }
  if (result.delivery === "failed") {
    toast.error(failMessage(result.failReason));
    return;
  }
  if (result.delivery === "queued") {
    toast.success(`Receipt queued${who} — it will go out shortly.`);
    return;
  }
  toast.success(patientName ? `Receipt sent${who} on WhatsApp.` : "Receipt sent on WhatsApp.");
}
