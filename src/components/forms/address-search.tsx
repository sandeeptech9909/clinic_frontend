"use client";

import type { ClinicDayHours } from "@/lib/clinic-hours";
import { INDIAN_STATES, type ClinicLocationValue } from "@/lib/india";
import { cn } from "@/lib/utils";
import { Loader2, MapPin, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

/** Set NEXT_PUBLIC_GOOGLE_MAPS_API_KEY (Places API (New) enabled, restricted to your domains) to turn search on. */
const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() ?? "";

export type PickedPlace = {
  location: ClinicLocationValue;
  /** The clinic's Google Maps page, for the "Directions" link patients get. */
  mapsUrl: string | null;
  name: string | null;
  /** The clinic's phone on Google, as 10 digits, when it has an Indian mobile or landline. */
  phone: string | null;
  /** Where patients write a Google review of this clinic. */
  reviewUrl: string | null;
  /** The weekly hours on Google, Sunday first, or null when Google has none. */
  weeklyHours: ClinicDayHours[] | null;
};

type TimePoint = { day: number; hour: number; minute: number };
type OpeningHours = { periods?: Array<{ open: TimePoint; close?: TimePoint | null }> } | null;

type AddressComponent = { longText?: string | null; shortText?: string | null; types: string[] };
type PlaceResult = {
  addressComponents?: AddressComponent[];
  formattedAddress?: string | null;
  displayName?: string | null;
  googleMapsURI?: string | null;
  id?: string;
  nationalPhoneNumber?: string | null;
  regularOpeningHours?: OpeningHours;
  fetchFields: (request: { fields: string[] }) => Promise<unknown>;
};
type Prediction = {
  placeId: string;
  text: { toString(): string };
  mainText?: { toString(): string } | null;
  secondaryText?: { toString(): string } | null;
  toPlace: () => PlaceResult;
};
type PlacesLibrary = {
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (request: Record<string, unknown>) => Promise<{ suggestions: Array<{ placePrediction?: Prediction | null }> }>;
  };
  AutocompleteSessionToken: new () => unknown;
};

let placesPromise: Promise<PlacesLibrary> | null = null;

/** Loads Google's Places library once per page, the way Google's own bootstrap loader does. */
function loadPlaces(): Promise<PlacesLibrary> {
  if (placesPromise) return placesPromise;
  placesPromise = new Promise<PlacesLibrary>((resolve, reject) => {
    const w = window as unknown as { google?: { maps?: { importLibrary?: (name: string) => Promise<unknown> } }; __ctPlacesReady?: () => void };
    const ready = () => {
      const importLibrary = w.google?.maps?.importLibrary;
      if (!importLibrary) return reject(new Error("Google Maps did not load"));
      importLibrary("places").then((lib) => resolve(lib as PlacesLibrary), reject);
    };
    if (w.google?.maps?.importLibrary) return ready();
    w.__ctPlacesReady = ready;
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(API_KEY)}&v=weekly&loading=async&callback=__ctPlacesReady&region=IN`;
    script.async = true;
    script.onerror = () => {
      placesPromise = null;
      reject(new Error("Google Maps did not load"));
    };
    document.head.appendChild(script);
  });
  return placesPromise;
}

// Older or longer names Google sometimes gives, mapped to the official ones the API accepts.
const STATE_ALIASES: Record<string, string> = {
  orissa: "Odisha",
  pondicherry: "Puducherry",
  "national capital territory of delhi": "Delhi",
  "nct of delhi": "Delhi",
  "new delhi": "Delhi",
  "andaman & nicobar islands": "Andaman and Nicobar Islands",
  "jammu & kashmir": "Jammu and Kashmir",
  "dadra and nagar haveli": "Dadra and Nagar Haveli and Daman and Diu",
  "daman and diu": "Dadra and Nagar Haveli and Daman and Diu",
  uttaranchal: "Uttarakhand",
};

/** Google's state name as one of India's official names, or "" so the person picks it. */
function indianState(name: string) {
  const key = name.trim().toLowerCase().replace(/\s+/g, " ");
  if (!key) return "";
  return INDIAN_STATES.find((state) => state.toLowerCase() === key) ?? STATE_ALIASES[key] ?? "";
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Google's opening periods as the clinic's weekly hours (0 = Sunday), up to two shifts a day. */
export function googleHoursToWeek(hours: OpeningHours): ClinicDayHours[] | null {
  const periods = hours?.periods ?? [];
  if (periods.length === 0) return null;
  // Open all the time: one period with no close.
  if (periods.length === 1 && !periods[0]!.close) {
    return [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, closed: false, open24Hours: true, shifts: [] }));
  }
  return [0, 1, 2, 3, 4, 5, 6].map((weekday) => {
    const shifts = periods
      .filter((period) => period.open.day === weekday && period.close)
      .map((period) => {
        const open = `${pad(period.open.hour)}:${pad(period.open.minute)}`;
        // Past midnight: the shift ends at the day's last minute.
        const close = period.close!.day !== weekday ? "23:59" : `${pad(period.close!.hour)}:${pad(period.close!.minute)}`;
        return { openTime: open, closeTime: close };
      })
      .filter((shift) => shift.openTime < shift.closeTime)
      .sort((a, b) => a.openTime.localeCompare(b.openTime))
      .slice(0, 2);
    return { weekday, closed: shifts.length === 0, open24Hours: false, shifts };
  });
}

/** A 10-digit Indian number from Google's "079 1234 5678" or "098765 43210". */
function indianPhone(text?: string | null) {
  const digits = (text ?? "").replace(/\D/g, "").replace(/^(91|0)/, "");
  return digits.length === 10 ? digits : null;
}

function pick(components: AddressComponent[], ...types: string[]) {
  for (const type of types) {
    const hit = components.find((component) => component.types.includes(type));
    if (hit?.longText) return hit.longText;
  }
  return "";
}

/** Google's address parts, mapped to the clinic's: street and area, city, state, and PIN code. */
export function placeToLocation(place: Pick<PlaceResult, "addressComponents" | "formattedAddress" | "displayName">): ClinicLocationValue {
  const parts = place.addressComponents ?? [];
  const city = pick(parts, "locality", "postal_town", "administrative_area_level_3", "administrative_area_level_2");
  const googleState = pick(parts, "administrative_area_level_1");
  const state = indianState(googleState);
  const pincode = pick(parts, "postal_code");
  const street = [
    pick(parts, "subpremise"),
    pick(parts, "premise", "establishment"),
    [pick(parts, "street_number"), pick(parts, "route")].filter(Boolean).join(" "),
    pick(parts, "sublocality_level_2", "neighborhood"),
    pick(parts, "sublocality_level_1", "sublocality"),
  ].filter(Boolean);
  let addressLine = [...new Set(street)].join(", ");
  // A business found by name may have no street parts: use Google's line minus city, state, PIN.
  if (!addressLine && place.formattedAddress) {
    addressLine = place.formattedAddress
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part && !part.includes(city) && !part.includes(googleState) && !/^\d{6}$/.test(part) && part !== "India")
      .join(", ");
  }
  const name = place.displayName?.trim();
  if (name && !addressLine.toLowerCase().includes(name.toLowerCase())) addressLine = [name, addressLine].filter(Boolean).join(", ");
  return { addressLine, city, state, pincode };
}

/**
 * Find the clinic on Google and fill the address in one tap. Optional: without a key, or if Google
 * is unreachable, nothing shows and the fields below are typed by hand as before.
 */
export function AddressSearch({ onPick, className }: { onPick: (place: PickedPlace) => void; className?: string }) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Prediction[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [active, setActive] = useState(0);
  const session = useRef<unknown>(null);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!API_KEY) return;
    const text = query.trim();
    if (text.length < 3) {
      setItems([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        setBusy(true);
        setNotice("");
        const places = await loadPlaces();
        session.current ??= new places.AutocompleteSessionToken();
        const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: text,
          sessionToken: session.current,
          includedRegionCodes: ["in"],
          language: "en",
        });
        if (cancelled) return;
        setItems(suggestions.map((row) => row.placePrediction).filter((row): row is Prediction => Boolean(row)).slice(0, 6));
        setActive(0);
        setOpen(true);
      } catch (err) {
        if (cancelled) return;
        setItems([]);
        setOpen(false);
        // Keep the field visible so staff can still type the address by hand below.
        const message = err instanceof Error ? err.message : String(err ?? "");
        const denied =
          /ACCESS_DENIED|PERMISSION_DENIED|Permission denied|ApiNotActivated|REQUEST_DENIED/i.test(message);
        setNotice(
          denied
            ? "Google Places is blocked for this API key (enable Places API New + Maps JavaScript API, check key restrictions / account verification). Type the address below."
            : "Could not search Google right now. Type the address below.",
        );
        console.warn("[AddressSearch]", message || err);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function choose(prediction: Prediction) {
    setOpen(false);
    setBusy(true);
    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ["id", "addressComponents", "formattedAddress", "displayName", "googleMapsURI", "nationalPhoneNumber", "regularOpeningHours"],
      });
      // ClinicTurn is for clinics in India only.
      const country = place.addressComponents?.find((part) => part.types.includes("country"))?.shortText;
      if (country && country.toUpperCase() !== "IN") {
        setNotice("That place is outside India. Pick a clinic in India, or type the address below.");
        return;
      }
      setNotice("");
      onPick({
        location: placeToLocation(place),
        mapsUrl: place.googleMapsURI ?? null,
        name: place.displayName ?? null,
        phone: indianPhone(place.nationalPhoneNumber),
        reviewUrl: place.id ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(place.id)}` : null,
        weeklyHours: googleHoursToWeek(place.regularOpeningHours ?? null),
      });
      setQuery(prediction.mainText?.toString() ?? prediction.text.toString());
      // A new search starts a new billing session, as Google asks.
      session.current = null;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err ?? "");
      setNotice(
        /ACCESS_DENIED|PERMISSION_DENIED|Permission denied|REQUEST_DENIED/i.test(message)
          ? "Google could not open that place (Places permission). Type the address below."
          : "Could not load that place. Type the address below.",
      );
      console.warn("[AddressSearch] choose", message || err);
    } finally {
      setBusy(false);
    }
  }

  if (!API_KEY) return null;

  return (
    <div ref={box} className={cn("relative", className)}>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-primary" />
        <input
          className="h-12 w-full rounded-xl border-2 border-primary/30 bg-card pr-10 pl-10 text-sm font-medium text-foreground outline-none transition-colors placeholder:font-normal placeholder:text-muted-foreground hover:border-primary/50 focus:border-primary focus:ring-4 focus:ring-primary/10"
          placeholder="Search your clinic in India, e.g. Smile Dental Navrangpura"
          aria-label="Search your clinic on Google"
          role="combobox"
          aria-controls={listId}
          aria-expanded={open && items.length > 0}
          aria-autocomplete="list"
          autoComplete="off"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setNotice("");
          }}
          onFocus={() => items.length > 0 && setOpen(true)}
          onKeyDown={(event) => {
            if (!open || items.length === 0) return;
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((index) => Math.min(index + 1, items.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter") {
              event.preventDefault();
              const chosen = items[active];
              if (chosen) void choose(chosen);
            } else if (event.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        <span className="absolute top-1/2 right-3 -translate-y-1/2">
          {busy ? (
            <Loader2 className="size-4 animate-spin text-muted-foreground" />
          ) : query ? (
            <button type="button" aria-label="Clear search" className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-muted" onClick={() => { setQuery(""); setItems([]); }}>
              <X className="size-3.5" />
            </button>
          ) : null}
        </span>
      </div>
      {notice ? (
        <p role="alert" className="mt-1.5 text-xs font-medium text-destructive">
          {notice}
        </p>
      ) : null}
      {open && items.length > 0 ? (
        <ul id={listId} role="listbox" className="absolute z-50 mt-1.5 max-h-72 w-full overflow-auto rounded-xl border border-border bg-card p-1 shadow-xl">
          {items.map((item, index) => (
            <li key={item.placeId} role="option" aria-selected={index === active}>
              <button
                type="button"
                onMouseEnter={() => setActive(index)}
                onClick={() => void choose(item)}
                className={cn("flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left", index === active ? "bg-primary/8" : "hover:bg-muted/60")}
              >
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-foreground">{item.mainText?.toString() ?? item.text.toString()}</span>
                  {item.secondaryText ? <span className="block truncate text-xs text-muted-foreground">{item.secondaryText.toString()}</span> : null}
                </span>
              </button>
            </li>
          ))}
          <li className="px-3 pt-1.5 pb-1 text-right text-[10px] text-muted-foreground">Powered by Google</li>
        </ul>
      ) : null}
    </div>
  );
}
