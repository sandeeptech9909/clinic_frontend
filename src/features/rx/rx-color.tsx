"use client";

import { useState } from "react";
import type { CSSProperties } from "react";

export const DEFAULT_RX_COLOR = "#536409";
const choices = [DEFAULT_RX_COLOR, "#0F766E", "#2457A6", "#5F418F", "#993C54", "#26364A"];
const hex = /^#[a-f0-9]{6}$/i;

export function sheetColors(value?: string) {
  const accent = value && hex.test(value) ? value : DEFAULT_RX_COLOR;
  const luminance = [1, 3, 5].reduce((sum, index, i) => {
    const c = parseInt(accent.slice(index, index + 2), 16) / 255;
    return sum + [0.2126, 0.7152, 0.0722][i]! * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);
  return {
    "--rx-color": accent,
    "--rx-ink": luminance > 0.14 ? "#0f2a27" : accent,
    "--rx-contrast": luminance > 0.18 ? "#000000" : "#ffffff",
    "--rx-tint": "color-mix(in srgb, var(--rx-color) 7%, white)",
  } as CSSProperties;
}

export function RxColor({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const [typing, setTyping] = useState<string | null>(null);
  const choose = (color: string) => { setTyping(null); onChange(color.toUpperCase()); };
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-semibold">Prescription color</legend>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-2">
          <input type="color" aria-label="Choose prescription color" value={value}
            onChange={e => choose(e.target.value)} className="size-7 cursor-pointer bg-transparent" />
          <input aria-label="Prescription HEX code" className="w-[5.2rem] bg-transparent font-mono text-[13px] uppercase"
            spellCheck={false} maxLength={7} value={typing ?? value} onFocus={e => e.target.select()}
            onChange={e => {
              const raw = e.target.value.trim();
              const next = raw.startsWith("#") ? raw : "#" + raw;
              setTyping(raw);
              if (hex.test(next)) onChange(next.toUpperCase());
            }}
            onBlur={() => setTyping(null)} />
        </label>
        <div className="flex gap-1.5">
          {choices.map(color => <button type="button" key={color} aria-label={"Use " + color} aria-pressed={value === color}
            onClick={() => choose(color)} style={{backgroundColor:color}}
            className="size-6 rounded-full border border-black/10 aria-pressed:ring-2 aria-pressed:ring-foreground/70 aria-pressed:ring-offset-2" />)}
        </div>
        <button type="button" className="text-xs font-semibold text-primary hover:underline" onClick={() => choose(DEFAULT_RX_COLOR)}>Reset</button>
      </div>
      {typing !== null && !hex.test(typing.startsWith("#") ? typing : "#" + typing) &&
        <p className="mt-1 text-xs text-muted-foreground">Enter six hex digits, e.g. #2457A6. The last valid color stays active.</p>}
    </fieldset>
  );
}
