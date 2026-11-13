"use client";

import { INDIAN_STATES, type ClinicLocationValue } from "@/lib/india";
import { MapPin } from "lucide-react";

/**
 * The clinic's address in parts: what patients see on WhatsApp, the token slip, and the
 * prescription. Used on the clinic profile; the API turns it into one line.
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
  const set = (patch: Partial<ClinicLocationValue>) => onChange({ ...value, ...patch });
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
      <label className="label" htmlFor={`${idPrefix}-city`}>
        City / town
        <input
          id={`${idPrefix}-city`}
          className="field"
          placeholder="e.g. Ahmedabad"
          autoComplete="address-level2"
          value={value.city}
          onChange={(event) => set({ city: event.target.value })}
        />
      </label>
      <label className="label" htmlFor={`${idPrefix}-state`}>
        State
        <select
          id={`${idPrefix}-state`}
          className="field"
          autoComplete="address-level1"
          value={value.state}
          onChange={(event) => set({ state: event.target.value })}
        >
          <option value="">Choose a state</option>
          {INDIAN_STATES.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </select>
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
