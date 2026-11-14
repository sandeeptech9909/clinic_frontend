"use client";

import { citiesForState, INDIAN_STATES, type ClinicLocationValue } from "@/lib/india";
import { MapPin } from "lucide-react";
import { useMemo, useState } from "react";

const OTHER_CITY = "__other__";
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
  const [forceOther, setForceOther] = useState(false);
  const [cityQuery, setCityQuery] = useState("");
  const cities = useMemo(() => citiesForState(value.state), [value.state]);
  const cityInList = Boolean(value.city) && cities.some((c) => c.toLowerCase() === value.city.trim().toLowerCase());
  const usingOther = forceOther || (Boolean(value.city) && Boolean(value.state) && !cityInList);

  const filteredCities = useMemo(() => {
    const q = cityQuery.trim().toLowerCase();
    if (!q) {
      // Prefer showing selected city + head of list so the select stays usable.
      const head = cities.slice(0, FILTER_LIMIT);
      if (cityInList && !head.some((c) => c.toLowerCase() === value.city.trim().toLowerCase())) {
        return [value.city, ...head];
      }
      return head;
    }
    const matches = cities.filter((c) => c.toLowerCase().includes(q));
    return matches.slice(0, FILTER_LIMIT);
  }, [cities, cityQuery, cityInList, value.city]);

  const selectValue = !value.state ? "" : usingOther ? OTHER_CITY : cityInList ? value.city : "";

  const set = (patch: Partial<ClinicLocationValue>) => onChange({ ...value, ...patch });

  function onStateChange(nextState: string) {
    setForceOther(false);
    setCityQuery("");
    const nextCities = citiesForState(nextState);
    const keepCity =
      value.city && nextCities.some((c) => c.toLowerCase() === value.city.trim().toLowerCase())
        ? value.city
        : nextCities.length === 1
          ? nextCities[0]
          : "";
    set({ state: nextState, city: keepCity });
  }

  function onCitySelect(next: string) {
    if (next === OTHER_CITY) {
      setForceOther(true);
      if (cityInList) set({ city: "" });
      return;
    }
    setForceOther(false);
    setCityQuery("");
    set({ city: next });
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

      <div className="flex flex-col gap-2">
        <label className="label" htmlFor={`${idPrefix}-city-search`}>
          City / town
          <input
            id={`${idPrefix}-city-search`}
            className="field"
            placeholder={value.state ? `Search ${cities.length} cities…` : "Choose state first"}
            value={cityQuery}
            disabled={!value.state}
            onChange={(event) => setCityQuery(event.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="sr-only" htmlFor={`${idPrefix}-city`}>
          Select city
        </label>
        <select
          id={`${idPrefix}-city`}
          className="field"
          autoComplete="address-level2"
          value={selectValue}
          disabled={!value.state}
          onChange={(event) => onCitySelect(event.target.value)}
        >
          <option value="">
            {!value.state
              ? "Choose state first"
              : cityQuery.trim()
                ? filteredCities.length
                  ? `Matching cities (${filteredCities.length}${cities.filter((c) => c.toLowerCase().includes(cityQuery.trim().toLowerCase())).length > FILTER_LIMIT ? "+" : ""})`
                  : "No match — pick Other"
                : `Choose a city (${cities.length})`}
          </option>
          {filteredCities.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
          {value.state ? <option value={OTHER_CITY}>Other (type below)</option> : null}
        </select>
        {value.state && !usingOther ? (
          <p className="text-[11px] text-muted-foreground">
            Type above to filter, then pick from the list. {cities.length.toLocaleString("en-IN")} towns in this state.
          </p>
        ) : null}
      </div>

      {usingOther ? (
        <label className="label sm:col-span-2" htmlFor={`${idPrefix}-city-other`}>
          Other city / town
          <input
            id={`${idPrefix}-city-other`}
            className="field"
            placeholder="Type the city or town name"
            autoComplete="address-level2"
            value={cityInList ? "" : value.city}
            onChange={(event) => set({ city: event.target.value })}
          />
        </label>
      ) : null}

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
