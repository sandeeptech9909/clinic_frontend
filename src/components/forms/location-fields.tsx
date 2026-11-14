"use client";

import { citiesForState, INDIAN_STATES, type ClinicLocationValue } from "@/lib/india";
import { MapPin, Search } from "lucide-react";
import { useMemo } from "react";

const FILTER_LIMIT = 80;

/**
 * The clinic's address in parts: what patients see on WhatsApp, the token slip, and the
 * prescription. City / town is filtered by state from the full India ULB city list.
 */
export function LocationFields({
  value,
  onChange,
  idPrefix = "clinic-location",
}: {
  value: ClinicLocationValue;
  onChange: (next: ClinicLocationValue) => void;
  idPrefix?: string;
}) {
  const cities = useMemo(() => citiesForState(value.state), [value.state]);
  const query = value.city.trim().toLowerCase();
  // One box: typing filters the state's towns as suggestions, and a town not on the list is typed in full.
  const suggestions = useMemo(() => {
    if (!query) return cities.slice(0, FILTER_LIMIT);
    const starts = cities.filter((city) => city.toLowerCase().startsWith(query));
    const contains = cities.filter((city) => !city.toLowerCase().startsWith(query) && city.toLowerCase().includes(query));
    return [...starts, ...contains].slice(0, FILTER_LIMIT);
  }, [cities, query]);
  const known = Boolean(query) && cities.some((city) => city.toLowerCase() === query);

  const set = (patch: Partial<ClinicLocationValue>) => onChange({ ...value, ...patch });

  function onStateChange(nextState: string) {
    const nextCities = citiesForState(nextState);
    const keepCity =
      value.city && nextCities.some((c) => c.toLowerCase() === value.city.trim().toLowerCase())
        ? value.city
        : nextCities.length === 1
          ? (nextCities[0] ?? "")
          : "";
    set({ state: nextState, city: keepCity });
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="label sm:col-span-2" htmlFor={`${idPrefix}-line`}>
        Address
        <div className="relative">
          <MapPin className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            id={`${idPrefix}-line`}
            className="field pl-10"
            placeholder="Building, street, and area, e.g. 102 Apollo Enclave, Navrangpura"
            autoComplete="street-address"
            value={value.addressLine}
            onChange={(event) => set({ addressLine: event.target.value })}
          />
        </div>
      </label>

      <label className="label" htmlFor={`${idPrefix}-state`}>
        State
        <select
          id={`${idPrefix}-state`}
          className="field"
          autoComplete="address-level1"
          value={value.state}
          onChange={(event) => onStateChange(event.target.value)}
        >
          <option value="">Choose a state</option>
          {INDIAN_STATES.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </select>
      </label>

      <label className="label" htmlFor={`${idPrefix}-city`}>
        City / town
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            id={`${idPrefix}-city`}
            className="field pl-10"
            list={`${idPrefix}-city-list`}
            placeholder={value.state ? `Search ${cities.length.toLocaleString("en-IN")} towns` : "Choose the state first"}
            disabled={!value.state}
            autoComplete="address-level2"
            value={value.city}
            onChange={(event) => set({ city: event.target.value })}
          />
          <datalist id={`${idPrefix}-city-list`}>
            {suggestions.map((city) => (
              <option key={city} value={city} />
            ))}
          </datalist>
        </div>
        {value.state && query && !known ? (
          <span className="text-[11px] font-normal text-muted-foreground">Not on our list? That is fine: we will save it as typed.</span>
        ) : null}
      </label>

      <label className="label" htmlFor={`${idPrefix}-pincode`}>
        PIN code
        <input
          id={`${idPrefix}-pincode`}
          className="field font-mono tracking-wider"
          placeholder="380009"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          value={value.pincode}
          onChange={(event) => set({ pincode: event.target.value.replace(/\D/g, "").slice(0, 6) })}
        />
      </label>
    </div>
  );
}
