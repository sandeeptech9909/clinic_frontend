"use client";

import { Input, labelClass } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { useId } from "react";

/** Years and months from a YYYY-MM-DD date of birth to today; null for a bad, future or over-120 date. */
export function ageFromBirthDate(value: string, today = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const born = new Date(year, month - 1, day);
  if (born.getFullYear() !== year || born > today) return null;
  let months = (today.getFullYear() - year) * 12 + (today.getMonth() - (month - 1));
  if (today.getDate() < day) months -= 1;
  const years = Math.floor(months / 12);
  return years > 120 ? null : { years, months };
}

/** Optional date of birth next to the age: picking it fills the age; shows months for a baby. */
export function BirthDateField({
  value,
  onChange,
  className,
  label = "Date of birth",
}: {
  value: string;
  onChange: (value: string, years: number | null) => void;
  className?: string;
  label?: string;
}) {
  const age = value ? ageFromBirthDate(value) : null;
  const describedBy = useId();
  const max = new Date().toLocaleDateString("en-CA");
  return (
    <label className={labelClass}>
      <span>
        {label} <span className="font-normal text-muted-foreground">(optional)</span>
      </span>
      <Input
        type="date"
        max={max}
        min="1900-01-01"
        className={cn(className, "text-sm")}
        value={value}
        onChange={(event) => onChange(event.target.value, ageFromBirthDate(event.target.value)?.years ?? null)}
        aria-label="Date of birth"
        aria-describedby={describedBy}
      />
      {value ? (
        <span id={describedBy} className={cn("text-[12px] font-normal", age ? "text-muted-foreground" : "text-destructive")}>
          {!age ? "Check the date" : age.years >= 1 ? `${age.years} ${age.years === 1 ? "year" : "years"} old` : `${age.months} ${age.months === 1 ? "month" : "months"} old`}
        </span>
      ) : null}
    </label>
  );
}
