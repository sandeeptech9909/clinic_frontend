"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { AUTH_FIELD } from "../auth-frame";
import { FieldHint } from "./field-hint";
import { normalizeIndianMobile, SPECIALTIES, slugify, type ClinicDetails } from "./register-model";
import type { FieldCheck } from "./use-availability";

export type ClinicChecks = { slug: FieldCheck; phone: FieldCheck };

/** Step 1: the practice. Only what the clinic needs to start taking WhatsApp bookings. */
export function ClinicStep({
  value,
  onChange,
  checks,
}: {
  value: ClinicDetails;
  onChange: (next: ClinicDetails) => void;
  checks: ClinicChecks;
}) {
  const { slug: slugCheck, phone: phoneCheck } = checks;
  // Made from the clinic name. If another clinic has it, the next free one is used.
  const bookingCode = slugCheck.state === "taken" && slugCheck.suggestion ? slugCheck.suggestion : value.slug;

  return (
    <fieldset className="auth-fieldset">
      <legend className="sr-only">Your clinic</legend>
      <div role="radiogroup" aria-label="What do you run?" className="grid grid-cols-2 gap-2">
        {(
          [
            ["clinic", "A clinic", "Doctors see patients"],
            ["lab", "A lab", "Tests and home collection"],
          ] as const
        ).map(([kind, title, hint]) => (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={value.kind === kind}
            onClick={() => onChange({ ...value, kind })}
            className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${value.kind === kind ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border bg-card hover:border-primary/50"}`}
          >
            <span className="block text-sm font-semibold">{title}</span>
            <span className="block text-[11px] text-muted-foreground">{hint}</span>
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="reg-clinic">{value.kind === "lab" ? "Lab name" : "Clinic name"}</label>
        <input
          id="reg-clinic"
          className={AUTH_FIELD}
          value={value.clinicName}
          placeholder={value.kind === "lab" ? "e.g. Greenfield Diagnostics" : "e.g. Greenfield Clinic"}
          autoComplete="organization"
          autoFocus
          onChange={(event) => {
            const clinicName = event.target.value;
            onChange({ ...value, clinicName, slug: slugify(clinicName) });
          }}
          required
        />
      </div>

      {value.slug.length >= 2 ? (
        <p className="-mt-1 flex flex-wrap items-center gap-1.5 rounded-lg border border-[#d7ebee] bg-[#f4fafb] px-3 py-2 text-[12px] text-[#4e6978]" aria-live="polite">
          {slugCheck.state === "checking" ? (
            <>
              <Loader2 className="size-3 animate-spin" aria-hidden /> Reserving your WhatsApp booking code…
            </>
          ) : (
            <>
              Patients will book on WhatsApp by sending{" "}
              <b className="font-mono text-[#0f766e]">BOOK {bookingCode}</b>
            </>
          )}
        </p>
      ) : null}

      {value.kind === "clinic" ? (
      <div>
        <label htmlFor="reg-specialty">Specialty</label>
        <select
          id="reg-specialty"
          className={AUTH_FIELD}
          value={value.specialty}
          onChange={(event) => onChange({ ...value, specialty: event.target.value })}
        >
          {SPECIALTIES.map((specialty) => (
            <option key={specialty} value={specialty}>
              {specialty}
            </option>
          ))}
        </select>
      </div>
      ) : null}

      <div>
        <label htmlFor="reg-phone">Clinic mobile number</label>
        <div className="flex gap-2">
          <span
            className="inline-flex h-[49px] shrink-0 items-center rounded-[10px] border border-[#dfe9ef] bg-[#f3f8fa] px-3 text-xs font-medium text-[#4e6978]"
            aria-hidden="true"
          >
            +91
          </span>
          <input
            id="reg-phone"
            className={AUTH_FIELD}
            value={value.phone}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="98765 43210"
            aria-describedby="reg-phone-hint"
            aria-label="Clinic mobile number, India +91"
            onChange={(event) => onChange({ ...value, phone: normalizeIndianMobile(event.target.value) })}
            required
          />
        </div>
        <FieldHint
          id="reg-phone-hint"
          check={phoneCheck}
          hint="Shown to patients. One free trial per mobile number."
          taken={
            <>
              This number already has a ClinicTurn clinic.{" "}
              <Link className="font-semibold text-[#07858d] underline" href="/login">
                Sign in
              </Link>
            </>
          }
        />
      </div>
    </fieldset>
  );
}
