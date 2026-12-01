"use client";

import { useEffect, useState } from "react";

export function LocalQr({ value, alt, size, className }: { value: string; alt: string; size: number; className?: string }) {
  const [image, setImage] = useState<{ value: string; src: string }>();
  useEffect(() => {
    let active = true;
    void import("qrcode").then(({ default: qr }) => qr.toDataURL(value, { width: size * 2, margin: 2 }))
      .then(src => { if (active) setImage({ value, src }); })
      .catch(() => {});
    return () => { active = false; };
  }, [value, size]);
  if (image?.value !== value) return null;
  return <img src={image.src} alt={alt} width={size} height={size} className={className} />;
}
