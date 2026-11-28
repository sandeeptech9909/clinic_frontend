"use client";

import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/** A ring split into parts with small gaps, a label in the middle. Plain SVG. */
export function Donut({
  parts,
  size = 112,
  stroke = 14,
  children,
  className,
}: {
  parts: Array<{ key: string; value: number; stroke: string }>;
  size?: number;
  stroke?: number;
  children?: ReactNode;
  className?: string;
}) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const gap = parts.filter((part) => part.value > 0).length > 1 ? 3 : 0;
  let offset = 0;
  return (
    <div className={cn("relative grid place-items-center", className)}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} className="stroke-muted" />
        {total > 0
          ? parts.map((part) => {
              if (!part.value) return null;
              const dash = Math.max(0, (part.value / total) * length - gap);
              const circle = <circle key={part.key} cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} strokeDasharray={`${dash} ${length}`} strokeDashoffset={-offset} className={part.stroke} />;
              offset += (part.value / total) * length;
              return circle;
            })
          : null}
      </svg>
      {children ? <div className="absolute text-center">{children}</div> : null}
    </div>
  );
}
