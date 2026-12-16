"use client";

import { Input, labelClass } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { AddressSearch, type PickedPlace } from "@/components/forms/address-search";

const GOOGLE_SEARCH_ON = Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim());
import { INDIAN_STATES, type ClinicLocationValue } from "@/lib/india";
import { citiesForState, useCities } from "@/lib/india-cities";
import { cn } from "@/lib/utils";
import { apiRequest } from "@/api/client";
import { z } from "zod";

const pincodeSchema = z.object({ pincode: z.string(), state: z.string().nullable(), city: z.string().nullable(), district: z.string().nullable(), areas: z.array(z.string()) });
import { Check, ChevronDown, MapPin, Search } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const FILTER_LIMIT = 100;

/**
 * The clinic's address in parts: what patients see on WhatsApp, the token slip, and the
 * prescription. City / town is filtered by state from the full India ULB city list.
 */
export function LocationFields({
  value,
  onChange,
  idPrefix = "clinic-location",
  onMapsUrl,
  onPlace,
  search = true,
}: {
  /** Everything else Google knows about the picked clinic: phone, hours, review link. */
  onPlace?: (place: PickedPlace) => void;
  value: ClinicLocationValue;
  onChange: (next: ClinicLocationValue) => void;
  idPrefix?: string;
  /** Called with the clinic's Google Maps link when it is found on Google. */
  onMapsUrl?: (url: string) => void;
  /** Offer "Search your clinic on Google" above the fields (shown only when a Maps key is set). */
  search?: boolean;
}) {
  const { cities, ready: citiesReady } = useCities(value.state);
  const [cityOpen, setCityOpen] = useState(false);
  const [filled, setFilled] = useState<string[] | null>(null);
  const [cityQuery, setCityQuery] = useState("");
  const cityTriggerRef = useRef<HTMLButtonElement | null>(null);
  const cityPanelRef = useRef<HTMLDivElement | null>(null);
  const citySearchRef = useRef<HTMLInputElement | null>(null);
  const [cityPos, setCityPos] = useState<{
    left: number;
    width: number;
    maxHeight: number;
    top?: number;
    bottom?: number;
  } | null>(null);

  const filterText = (cityOpen ? cityQuery : value.city).trim().toLowerCase();
  const suggestions = useMemo(() => {
    if (!filterText) return cities.slice(0, FILTER_LIMIT);
    const starts = cities.filter((city) => city.toLowerCase().startsWith(filterText));
    const contains = cities.filter(
      (city) => !city.toLowerCase().startsWith(filterText) && city.toLowerCase().includes(filterText),
    );
    return [...starts, ...contains].slice(0, FILTER_LIMIT);
  }, [cities, filterText]);

  const known = Boolean(value.city.trim()) && cities.some((city) => city.toLowerCase() === value.city.trim().toLowerCase());

  const valueRef = useRef(value);
  const set = (patch: Partial<ClinicLocationValue>) => {
    const next = { ...value, ...patch };
    // Read again after a download (the town list, a PIN), before the next render may have run.
    valueRef.current = next;
    onChange(next);
  };

  // A full PIN fills the state and city (India Post's directory, the PIN's region as a fallback).
  const [pinNote, setPinNote] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);
  async function onPincode(raw: string) {
    const pincode = raw.replace(/\D/g, "").slice(0, 6);
    set({ pincode });
    setPinNote(null);
    if (!/^[1-9]\d{5}$/.test(pincode)) {
      if (pincode.length === 6) setPinNote({ tone: "warn", text: "A PIN code has 6 digits and does not start with 0." });
      return;
    }
    const found = await apiRequest({ url: `/pincode/${pincode}` }, pincodeSchema).catch(() => null);
    const stateCities = found?.state ? await citiesForState(found.state) : [];
    const current = valueRef.current;
    if (!found || current.pincode !== pincode) return;
    if (!found.state) {
      setPinNote({ tone: "warn", text: "We do not know this PIN code. Check it once." });
      return;
    }
    const matchCity = (name: string | null) => (name ? (stateCities.find((city) => city.toLowerCase() === name.toLowerCase()) ?? name) : null);
    const cityInState = current.city.trim() && current.state === found.state;
    const city = cityInState ? current.city : (matchCity(found.city) ?? (current.state === found.state ? current.city : ""));
    onChange({ ...current, pincode, state: found.state, city });
    setPinNote({
      tone: "ok",
      text: `PIN ${pincode}: ${[found.areas[0], city || found.city, found.state].filter(Boolean).join(", ")}${current.state && current.state !== found.state ? ` (state changed from ${current.state})` : ""}`,
    });
  }

  async function onStateChange(nextState: string) {
    setCityOpen(false);
    setCityQuery("");
    set({ state: nextState, city: "" });
    const typed = value.city;
    const nextCities = await citiesForState(nextState);
    const keepCity =
      typed && nextCities.some((c) => c.toLowerCase() === typed.trim().toLowerCase())
        ? typed
        : nextCities.length === 1
          ? (nextCities[0] ?? "")
          : "";
    // Only while that state is still chosen and no city was picked meanwhile.
    const current = valueRef.current;
    if (keepCity && current.state === nextState && !current.city) onChange({ ...current, city: keepCity });
  }

  function pickCity(city: string) {
    set({ city });
    setCityQuery("");
    setCityOpen(false);
  }

  function applyCustomCity() {
    const next = cityQuery.trim();
    if (!next) return;
    pickCity(next);
  }

  useEffect(() => {
    if (!value.state) setCityOpen(false);
  }, [value.state]);

  useLayoutEffect(() => {
    if (!cityOpen) {
      setCityPos(null);
      return;
    }
    function placeMenu() {
      const trigger = cityTriggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const gap = 6;
      const spaceBelow = window.innerHeight - rect.bottom - gap - 16;
      const spaceAbove = rect.top - gap - 16;
      const openDown = spaceBelow >= 220 || spaceBelow >= spaceAbove;
      const maxHeight = Math.min(360, Math.max(200, openDown ? spaceBelow : spaceAbove));
      setCityPos(
        openDown
          ? { top: rect.bottom + gap, left: rect.left, width: rect.width, maxHeight }
          : { bottom: window.innerHeight - rect.top + gap, left: rect.left, width: rect.width, maxHeight },
      );
    }
    placeMenu();
    requestAnimationFrame(() => citySearchRef.current?.focus());

    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (cityTriggerRef.current?.contains(target) || cityPanelRef.current?.contains(target)) return;
      setCityOpen(false);
      setCityQuery("");
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setCityOpen(false);
        setCityQuery("");
      }
    }
    function onScroll(event: Event) {
      // Scrolling the page/section closes the menu; scrolling inside the city list does not.
      if (cityPanelRef.current?.contains(event.target as Node)) return;
      setCityOpen(false);
      setCityQuery("");
    }
    window.addEventListener("resize", placeMenu);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", placeMenu);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [cityOpen]);

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {search && GOOGLE_SEARCH_ON ? (
        <div className="flex flex-col gap-2 sm:col-span-2">
          <AddressSearch
            onPick={(place) => {
              // Google fills what it knows; anything it lacks keeps what was typed.
              onChange({
                addressLine: place.location.addressLine || value.addressLine,
                state: place.location.state || value.state,
                city: place.location.city || value.city,
                pincode: place.location.pincode || value.pincode,
              });
              if (place.mapsUrl) onMapsUrl?.(place.mapsUrl);
              onPlace?.(place);
              const missing = [
                !place.location.addressLine && "street",
                !place.location.state && "state",
                !place.location.city && "city",
                !place.location.pincode && "PIN code",
              ].filter((part): part is string => Boolean(part));
              setFilled(missing);
            }}
          />
          {filled ? (
            <p className={cn("flex items-start gap-1.5 text-xs font-medium", filled.length ? "text-warning" : "text-success")}>
              <Check className="mt-px size-3.5 shrink-0" />
              {filled.length
                ? `Filled from Google. Add the ${filled.join(", ")} below.`
                : "Filled from Google. Check the fields below, then save."}
            </p>
          ) : null}
          <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            or type it in, and fix anything Google got wrong
            <span className="h-px flex-1 bg-border" />
          </p>
        </div>
      ) : null}
      <label className={cn(labelClass, "sm:col-span-2")} htmlFor={`${idPrefix}-line`}>
        Address
        <div className="relative">
          <MapPin className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id={`${idPrefix}-line`}
            className="pl-10"
            placeholder="Building, street, and area, e.g. 102 Apollo Enclave, Navrangpura"
            autoComplete="street-address"
            value={value.addressLine}
            onChange={(event) => set({ addressLine: event.target.value })}
          />
        </div>
      </label>

      <label className={labelClass} htmlFor={`${idPrefix}-state`}>
        State
        <Select
          id={`${idPrefix}-state`}
          autoComplete="address-level1"
          value={value.state}
          onChange={(event) => void onStateChange(event.target.value)}
        >
          <option value="">Choose a state</option>
          {INDIAN_STATES.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </Select>
      </label>

      <div className={labelClass}>
        <span className="mb-1.5 block text-xs font-semibold text-foreground">City / town</span>
        <button
          ref={cityTriggerRef}
          id={`${idPrefix}-city`}
          type="button"
          disabled={!value.state}
          aria-haspopup="listbox"
          aria-expanded={cityOpen}
          onClick={() => {
            if (!value.state) return;
            setCityOpen((open) => {
              const next = !open;
              if (next) setCityQuery(value.city);
              else setCityQuery("");
              return next;
            });
          }}
          className={cn(
            "flex w-full items-center gap-2 rounded-xl border bg-card px-3 py-2.5 text-left transition-colors",
            !value.state && "cursor-not-allowed opacity-60",
            cityOpen ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-border/90",
          )}
        >
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <span
            className={cn(
              "min-w-0 flex-1 truncate text-sm",
              value.city ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {value.city
              ? value.city
              : value.state
                ? citiesReady
                  ? `Search ${cities.length.toLocaleString("en-IN")} towns`
                  : "Search towns"
                : "Choose the state first"}
          </span>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform",
              cityOpen && "rotate-180",
            )}
          />
        </button>

        {cityOpen && cityPos && typeof document !== "undefined"
          ? createPortal(
              <div
                ref={cityPanelRef}
                className="fixed z-[120] flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
                style={{
                  left: cityPos.left,
                  width: cityPos.width,
                  maxHeight: cityPos.maxHeight,
                  top: cityPos.top,
                  bottom: cityPos.bottom,
                }}
              >
                <div className="shrink-0 border-b border-border/70 p-2">
                  <Input
                    ref={citySearchRef}
                    className="h-9 text-sm"
                    placeholder="Type to search…"
                    value={cityQuery}
                    onChange={(event) => setCityQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter") return;
                      event.preventDefault();
                      if (suggestions[0]) pickCity(suggestions[0]);
                      else applyCustomCity();
                    }}
                  />
                </div>
                <ul role="listbox" className="min-h-0 flex-1 overflow-y-auto p-1.5">
                  {suggestions.map((city) => {
                    const active = value.city.trim().toLowerCase() === city.toLowerCase();
                    return (
                      <li key={city} role="option" aria-selected={active}>
                        <button
                          type="button"
                          onClick={() => pickCity(city)}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
                            active ? "bg-primary/8 font-semibold text-foreground" : "hover:bg-muted/60",
                          )}
                        >
                          <span className="min-w-0 flex-1">{city}</span>
                          {active ? <Check className="size-4 shrink-0 text-primary" /> : null}
                        </button>
                      </li>
                    );
                  })}
                  {suggestions.length === 0 ? (
                    <li className="px-3 py-4 text-center text-xs text-muted-foreground">
                      No match. Press Enter or Add to save “{cityQuery.trim() || "…"}”.
                    </li>
                  ) : null}
                </ul>
                <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border/70 p-2">
                  <p className="min-w-0 truncate text-[11px] text-muted-foreground">
                    {cities.length.toLocaleString("en-IN")} towns in {value.state}
                  </p>
                  <button
                    type="button"
                    className="shrink-0 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold hover:bg-muted disabled:opacity-50"
                    disabled={!cityQuery.trim()}
                    onClick={applyCustomCity}
                  >
                    Add
                  </button>
                </div>
              </div>,
              document.body,
            )
          : null}

        {citiesReady && value.state && value.city.trim() && !known ? (
          <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
            Not on our list — we will save it as typed.
          </span>
        ) : null}
      </div>

      <div className="flex flex-col">
      <label className={labelClass} htmlFor={`${idPrefix}-pincode`}>
        PIN code
        <Input
          id={`${idPrefix}-pincode`}
          className="font-mono tracking-wider"
          placeholder="380009"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          value={value.pincode}
          onChange={(event) => void onPincode(event.target.value)}
        />
      </label>
        {pinNote ? (
          <span className={cn("mt-1 flex items-start gap-1 text-[11px] font-medium", pinNote.tone === "ok" ? "text-success" : "text-warning")} aria-live="polite">
            {pinNote.tone === "ok" ? <Check className="mt-px size-3 shrink-0" /> : null}
            {pinNote.text}
          </span>
        ) : (
          <span className="mt-1 block text-[11px] font-normal text-muted-foreground">Type the PIN: the rest fills in by itself.</span>
        )}
      </div>
    </div>
  );
}
