import { useQuery } from "@tanstack/react-query";

export function useBookingQr(currentBookingUrl: string | null) {
  // Drawn here, not by a third-party QR service, so the stand always prints and the link is not shared.
  return useQuery({
    queryKey: ["booking-qr", currentBookingUrl],
    enabled: Boolean(currentBookingUrl),
    staleTime: Infinity,
    queryFn: async () => {
      const QRCode = (await import("qrcode")).default;
      return QRCode.toDataURL(currentBookingUrl ?? "", { width: 640, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f3d3a", light: "#ffffff" } });
    },
  });
}
