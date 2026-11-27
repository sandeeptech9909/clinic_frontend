"use client";

import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";

export type LineSeries = { name: string; color: string; points: Array<{ x: string; y: number | null }>; dashed?: boolean };

/**
 * A small line chart in plain SVG for growth and home readings: one or two series over dates,
 * an optional band for the healthy range, the last value labelled. No chart library needed.
 */
export function LineChart({
  series,
  band,
  height = 160,
  unit,
  formatX = (x) => x.slice(8, 10) + "/" + x.slice(5, 7),
  className,
}: {
  series: LineSeries[];
  band?: { from: number; to: number; label?: string };
  height?: number;
  unit?: string;
  formatX?: (x: string) => string;
  className?: string;
}) {
  // Draw at the box's real width so labels stay readable on a phone instead of shrinking.
  const empty = !series.some((row) => row.points.some((point) => point.y != null));
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry?.contentRect.width ?? 0);
      if (next > 0) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [empty]);
  const xs = [...new Set(series.flatMap((row) => row.points.map((point) => point.x)))].sort();
  const values = series.flatMap((row) => row.points.map((point) => point.y)).filter((value): value is number => value != null);
  if (xs.length === 0 || values.length === 0) {
    return (
      <div ref={box} className={cn("w-full", className)}>
        <p className="rounded-xl bg-muted/50 px-4 py-8 text-center text-xs text-muted-foreground">No readings yet.</p>
      </div>
    );
  }
  const lows = band ? [...values, band.from] : values;
  const highs = band ? [...values, band.to] : values;
  let min = Math.min(...lows);
  let max = Math.max(...highs);
  const pad = Math.max(1, (max - min) * 0.12);
  min = Math.floor(min - pad);
  max = Math.ceil(max + pad);
  const left = 34;
  const right = 12;
  const top = 10;
  const bottom = 22;
  const x = (key: string) => (xs.length === 1 ? left + (width - left - right) / 2 : left + (xs.indexOf(key) / (xs.length - 1)) * (width - left - right));
  const y = (value: number) => top + (1 - (value - min) / (max - min || 1)) * (height - top - bottom);
  const ticks = [min, Math.round((min + max) / 2), max];
  const every = Math.max(1, Math.ceil(xs.length / Math.max(2, Math.floor(width / 70))));
  return (
    <div ref={box} className={cn("w-full", className)}>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={series.map((row) => row.name).join(", ")}>
        {band ? (
          <rect x={left} width={width - left - right} y={y(band.to)} height={Math.max(0, y(band.from) - y(band.to))} className="fill-success/10" />
        ) : null}
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} className="stroke-border" strokeDasharray="3 4" />
            <text x={left - 6} y={y(tick) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
              {tick}
            </text>
          </g>
        ))}
        {xs.map((key, index) =>
          index % every === 0 || index === xs.length - 1 ? (
            <text key={key} x={x(key)} y={height - 6} textAnchor="middle" className="fill-muted-foreground text-[11px]">
              {formatX(key)}
            </text>
          ) : null,
        )}
        {series.map((row) => {
          const points = row.points.filter((point): point is { x: string; y: number } => point.y != null).sort((a, b) => a.x.localeCompare(b.x));
          const last = points.at(-1);
          return (
            <g key={row.name}>
              <polyline
                fill="none"
                stroke={row.color}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeDasharray={row.dashed ? "6 5" : undefined}
                points={points.map((point) => `${x(point.x)},${y(point.y)}`).join(" ")}
              />
              {points.map((point) => (
                <circle key={point.x} cx={x(point.x)} cy={y(point.y)} r={3.5} fill="var(--card)" stroke={row.color} strokeWidth={2} />
              ))}
              {last ? (
                <text x={Math.min(x(last.x) + 6, width - right - 2)} y={y(last.y) - 8} textAnchor={x(last.x) > width - 60 ? "end" : "start"} className="fill-foreground text-[12px] font-semibold">
                  {last.y}
                  {unit ?? ""}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        {series.map((row) => (
          <span key={row.name} className="inline-flex items-center gap-1.5">
            <i className="h-0.5 w-3.5 rounded-full" style={{ background: row.color }} />
            {row.name}
          </span>
        ))}
        {band?.label ? (
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm bg-success/20" />
            {band.label}
          </span>
        ) : null}
      </div>
    </div>
  );
}
