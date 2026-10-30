const storageKey = (clinicId: string) => `clinicturn:desk-upi-vpa:${clinicId}`;

export function readDeskUpiVpa(clinicId: string): string {
  if (typeof window === "undefined" || !clinicId) return "";
  try {
    return window.localStorage.getItem(storageKey(clinicId))?.trim() || "";
  } catch {
    return "";
  }
}

export function writeDeskUpiVpa(clinicId: string, vpa: string) {
  if (typeof window === "undefined" || !clinicId) return;
  try {
    const clean = vpa.trim();
    if (clean) window.localStorage.setItem(storageKey(clinicId), clean);
    else window.localStorage.removeItem(storageKey(clinicId));
  } catch {
    // Private mode can block localStorage; payment can still be marked manually.
  }
}

/** Build a UPI intent URL for desk QR collection. */
export function buildUpiPayUrl(input: {
  vpa: string;
  payeeName: string;
  amount: number;
  note: string;
}): string | null {
  const pa = input.vpa.trim();
  if (!pa || !pa.includes("@")) return null;
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const params = new URLSearchParams({
    pa,
    pn: input.payeeName.trim() || "Clinic",
    am: amount.toFixed(2),
    cu: "INR",
    tn: input.note.slice(0, 80) || "OPD fee",
  });
  return `upi://pay?${params.toString()}`;
}

export function upiQrImageUrl(upiPayUrl: string, size = 200): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=8&data=${encodeURIComponent(upiPayUrl)}`;
}
