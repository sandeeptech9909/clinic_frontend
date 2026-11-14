const storageKey = (clinicId: string) => `clinicturn:desk-upi-vpa:${clinicId}`;

/** Common Indian UPI VPA shape: local-part @ handle (oksbi, paytm, ybl, …). */
const UPI_VPA_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,63}$/;

export function isValidUpiVpa(vpa: string): boolean {
  const clean = vpa.trim();
  if (!clean || clean.length > 320) return false;
  if (clean.toLowerCase().includes("clinicname@")) return false;
  return UPI_VPA_RE.test(clean);
}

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
    if (clean && isValidUpiVpa(clean)) window.localStorage.setItem(storageKey(clinicId), clean);
    else if (!clean) window.localStorage.removeItem(storageKey(clinicId));
  } catch {
    // Private mode can block localStorage; payment can still be marked manually.
  }
}

/** Build a UPI intent URL for desk QR collection (NPCI upi://pay). Amount optional for Settings preview QR. */
export function buildUpiPayUrl(input: {
  vpa: string;
  payeeName: string;
  amount?: number | null;
  note?: string;
}): string | null {
  const pa = input.vpa.trim();
  if (!isValidUpiVpa(pa)) return null;
  const params = new URLSearchParams({
    pa,
    pn: input.payeeName.trim() || "Clinic",
    cu: "INR",
  });
  const amount = input.amount == null ? null : Number(input.amount);
  if (amount != null) {
    if (!Number.isFinite(amount) || amount <= 0) return null;
    params.set("am", amount.toFixed(2));
  }
  const note = input.note?.trim();
  if (note) params.set("tn", note.slice(0, 80));
  return `upi://pay?${params.toString()}`;
}

/** Offline QR data-URL from a UPI intent (no third-party image host). */
export async function upiQrDataUrl(upiPayUrl: string, size = 200): Promise<string | null> {
  if (!upiPayUrl.startsWith("upi://")) return null;
  try {
    const QRCode = (await import("qrcode")).default;
    return await QRCode.toDataURL(upiPayUrl, {
      errorCorrectionLevel: "M",
      margin: 2,
      width: size,
      color: { dark: "#0f172a", light: "#ffffff" },
    });
  } catch {
    return null;
  }
}

/** @deprecated Prefer upiQrDataUrl — kept for any leftover callers. */
export function upiQrImageUrl(upiPayUrl: string, size = 200): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=8&data=${encodeURIComponent(upiPayUrl)}`;
}
