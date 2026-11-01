"use client";

import { upiQrDataUrl } from "@/lib/upi-pay";
import { cn } from "@/lib/utils";
import { Loader2, QrCode } from "lucide-react";
import { useEffect, useState } from "react";

export function UpiQrCode({
  upiPayUrl,
  size = 160,
  className,
  emptyHint = "Enter a valid clinic UPI ID to show the QR",
}: {
  upiPayUrl: string | null;
  size?: number;
  className?: string;
  emptyHint?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!upiPayUrl) {
      setSrc(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    void upiQrDataUrl(upiPayUrl, size).then((url) => {
      if (cancelled) return;
      setSrc(url);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [upiPayUrl, size]);

  if (!upiPayUrl) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 p-3 text-center",
          className,
        )}
        style={{ width: size, height: size }}
      >
        <QrCode className="size-8 text-muted-foreground" />
        <p className="mt-2 px-1 text-[11px] text-muted-foreground">{emptyHint}</p>
      </div>
    );
  }

  if (loading || !src) {
    return (
      <div
        className={cn(
          "grid place-items-center rounded-xl border border-border bg-white shadow-xs",
          className,
        )}
        style={{ width: size, height: size }}
      >
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt="UPI payment QR code"
      width={size}
      height={size}
      className={cn("rounded-xl border border-border bg-white p-2 shadow-xs", className)}
    />
  );
}
