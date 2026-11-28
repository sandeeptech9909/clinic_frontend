"use client";

import { cn } from "@/lib/utils";
import { useEffect, useId, useRef, useState } from "react";

export type AreaSeries = {
  name: string;
  values: number[];
  stroke: string;
  fill?: boolean;
};

/**
 * A smooth line through every point that never swings past them (monotone cubic, Fritsch–Carlson):
 * a day of 0 next to a busy day stays on 0 instead of dipping below the axis.
 */
function smoothPath(points: Array<[number, number]>) {
  const n = points.length;
  if (n < 2) return n ? `M ${points[0]![0]} ${points[0]![1]}` : "";
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx.push(points[i + 1]![0] - points[i]![0]);
    slope.push((points[i + 1]![1] - points[i]![1]) / (dx[i] || 1));
  }
  const tangent: number[] = [slope[0]!];
  for (let i = 1; i < n - 1; i += 1) tangent.push(slope[i - 1]! * slope[i]! <= 0 ? 0 : (slope[i - 1]! + slope[i]!) / 2);
  tangent.push(slope[n - 2]!);
  for (let i = 0; i < n - 1; i += 1) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i]! / slope[i]!;
    const b = tangent[i + 1]! / slope[i]!;
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      tangent[i] = t * a * slope[i]!;
      tangent[i + 1] = t * b * slope[i]!;
    }
  }
  let path = `M ${points[0]![0]} ${points[0]![1]}`;
  for (let i = 0; i < n - 1; i += 1) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[i + 1]!;
    const third = dx[i]! / 3;
    path += ` C ${x0 + third} ${y0 + tangent[i]! * third}, ${x1 - third} ${y1 - tangent[i + 1]! * third}, ${x1} ${y1}`;
  }
  return path;
}

/**
 * A soft area chart in plain SVG: smooth lines, a fading fill under the first series, light
 * guide lines, and a hover rail that shows every series' value for that day.
 */
export function AreaChart({
  labels,
  series,
  height = 180,
  every = 1,
  className,
}: {
  labels: string[];
  series: AreaSeries[];
  height?: number;
  /** Write every nth day under the axis (the hover box always names the day). */
  every?: number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const gradient = useId().replace(/:/g, "");
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry?.contentRect.width ?? 0);
      if (next > 0) setWidth(next);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const pad = { top: 12, right: 8, bottom: 22, left: 26 };
  const innerW = Math.max(10, width - pad.left - pad.right);
  // Room for about one date label every 52px, so a phone shows fewer dates instead of overlapping.
  const labelStep = Math.max(every, Math.ceil(labels.length / Math.max(2, Math.floor(innerW / 52))));
  // The last day is named too, unless it would sit on top of the label before it.
  const perPoint = labels.length > 1 ? innerW / (labels.length - 1) : innerW;
  const showLabel = (index: number) => index % labelStep === 0 || (index === labels.length - 1 && ((labels.length - 1) % labelStep) * perPoint >= 48);
  const innerH = height - pad.top - pad.bottom;
  const highest = Math.max(1, ...series.flatMap((row) => row.values));
  const step =
    highest <= 4
      ? 1
      : highest <= 10
        ? 2
        : highest <= 25
          ? 5
          : highest <= 50
            ? 10
            : Math.ceil(highest / 50) * 10;
  const peak = Math.max(4, Math.ceil(highest / step) * step);
  const ticks = [0, peak / 2, peak].map(Math.round);
  const x = (index: number) =>
    pad.left +
    (labels.length <= 1 ? innerW / 2 : (index / (labels.length - 1)) * innerW);
  const y = (value: number) => pad.top + innerH - (value / peak) * innerH;

  return (
    <div ref={box} className={cn("relative w-full", className)}>
      <svg
        width={width}
        height={height}
        className="block overflow-visible"
        role="img"
        aria-label={series
          .map((row) => `${row.name}: ${row.values.join(", ")}`)
          .join("; ")}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const relative = event.clientX - rect.left - pad.left;
          const index = Math.round((relative / innerW) * (labels.length - 1));
          setHover(Math.min(labels.length - 1, Math.max(0, index)));
        }}
      >
        <defs>
          <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={y(tick)}
              y2={y(tick)}
              className={tick === 0 ? "stroke-border" : "stroke-border/60"}
              strokeDasharray={tick === 0 ? undefined : "3 4"}
            />
            <text
              x={pad.left - 8}
              y={y(tick)}
              dy="0.32em"
              textAnchor="end"
              className="fill-muted-foreground text-[10px] tabular-nums"
            >
              {tick}
            </text>
          </g>
        ))}
        {series.map((row, seriesIndex) => {
          const points = row.values.map(
            (value, index) => [x(index), y(value)] as [number, number],
          );
          const line = smoothPath(points);
          return (
            <g key={row.name}>
              {row.fill && points.length > 1 ? (
                <path
                  d={`${line} L ${points.at(-1)![0]} ${y(0)} L ${points[0]![0]} ${y(0)} Z`}
                  fill={`url(#${gradient})`}
                />
              ) : null}
              <path
                d={line}
                fill="none"
                stroke={row.stroke}
                strokeWidth={seriesIndex === 0 ? 2.25 : 1.75}
                strokeLinecap="round"
                strokeDasharray={seriesIndex === 0 ? undefined : "4 4"}
              />
            </g>
          );
        })}
        {labels.map((label, index) =>
          !showLabel(index) && hover !== index ? null : (
            <text
              key={`${label}-${index}`}
              x={x(index)}
              y={height - 4}
              textAnchor="middle"
              className={cn(
                "text-[10.5px]",
                hover === index
                  ? "fill-foreground font-medium"
                  : "fill-muted-foreground",
              )}
            >
              {label}
            </text>
          ),
        )}
        {hover !== null ? (
          <g pointerEvents="none">
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={pad.top}
              y2={y(0)}
              className="stroke-foreground/20"
            />
            {series.map((row) => (
              <circle
                key={row.name}
                cx={x(hover)}
                cy={y(row.values[hover] ?? 0)}
                r={4}
                fill="var(--card)"
                stroke={row.stroke}
                strokeWidth={2}
              />
            ))}
          </g>
        ) : null}
      </svg>
      {hover !== null ? (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-foreground px-2.5 py-1.5 text-[11px] text-background shadow-pop"
          style={{ left: Math.min(width - 60, Math.max(60, x(hover))) }}
        >
          <p className="font-semibold">{labels[hover]}</p>
          {series.map((row) => (
            <p
              key={row.name}
              className="flex items-center gap-1.5 tabular-nums"
            >
              <i
                className="size-1.5 rounded-full"
                style={{ background: row.stroke }}
              />
              {row.name}{" "}
              <span className="ml-auto pl-2 font-semibold">
                {row.values[hover] ?? 0}
              </span>
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
