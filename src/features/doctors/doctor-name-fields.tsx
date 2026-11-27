"use client";

import { Input, labelClass } from "@/components/ui/field";

/** "Dr. Rajesh Mehta" → { first: "Rajesh", last: "Mehta" }. The last name keeps what follows the first space. */
export function splitDoctorName(name: string) {
  const bare = name.replace(/^\s*dr\.?\s*/i, "");
  const space = bare.indexOf(" ");
  return space < 0 ? { first: bare, last: "" } : { first: bare.slice(0, space), last: bare.slice(space + 1) };
}

export function joinDoctorName(first: string, last: string) {
  return last ? `Dr. ${first} ${last}` : `Dr. ${first}`;
}

/** The first name is what makes a doctor's name valid; "Dr." alone is not a name. */
export function doctorFirstName(name: string) {
  return splitDoctorName(name).first.trim();
}

/**
 * First and last name, with the "Dr." title added for them, so every doctor reads the same on
 * WhatsApp, the token slip, and the queue screen.
 */
export function DoctorNameFields({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const { first, last } = splitDoctorName(value);
  return (
    <div className="grid grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-2">
      <label className={labelClass}>
        First name *
        <div className="flex">
          <span className="inline-flex items-center rounded-l-xl border border-r-0 border-border bg-muted px-3 text-sm font-semibold text-muted-foreground">
            Dr.
          </span>
          <Input
            className="rounded-l-none"
            placeholder="Rajesh"
            autoComplete="off"
            value={first}
            onChange={(event) => onChange(joinDoctorName(event.target.value.replace(/\s+/g, ""), last))}
            required
          />
        </div>
      </label>
      <label className={labelClass}>
        Last name
        <Input
          
          placeholder="Mehta"
          autoComplete="off"
          value={last}
          onChange={(event) => onChange(joinDoctorName(first, event.target.value.replace(/^\s+/, "")))}
        />
      </label>
    </div>
  );
}
