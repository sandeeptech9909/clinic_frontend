"use client";

import { IndiaPrefix, OutlinedField, OutlinedInput } from "@/components/ui/outlined-field";
import { cn } from "@/lib/utils";
import { nameProblem } from "@/lib/signup-checks";
import { Building2, FlaskConical, Loader2, MessageCircle } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { FieldHint } from "./field-hint";
import { clinicFieldErrors, normalizeIndianMobile, slugify, type ClinicDetails } from "./register-model";
import { SpecialtyPicker } from "./specialty-picker";
import type { FieldCheck } from "./use-availability";

export type ClinicChecks = { slug: FieldCheck; phone: FieldCheck };

/** Step 1: the practice. Only what the clinic needs to start taking WhatsApp bookings. */
export function ClinicStep({
  value,
  onChange,
  checks,
  showAll = false,
}: {
  value: ClinicDetails;
  onChange: (next: ClinicDetails) => void;
  checks: ClinicChecks;
  /** Continue was pressed: show every box's problem, not only the ones already left. */
  showAll?: boolean;
}) {
  const [touched, setTouched] = useState({ clinicName: false, phone: false });
  const fieldErrors = clinicFieldErrors(value);
  const shown = (field: "clinicName" | "phone") => (touched[field] || showAll ? fieldErrors[field] : undefined);
  const { slug: slugCheck, phone: phoneCheck } = checks;
  // Made from the clinic name. If another clinic has it, the next free one is used.
  const bookingCode = slugCheck.state === "taken" && slugCheck.suggestion ? slugCheck.suggestion : value.slug;
  const phoneDigits = value.phone.replace(/\D/g, "");
  // Shown once they have typed something: a placeholder name is caught before Continue.
  const nameIssue = value.clinicName.trim().length >= 2 ? nameProblem(value.clinicName, "clinic") : null;

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0 [@media(max-height:860px)]:gap-4">
      <legend className="sr-only">Your clinic</legend>
      <div role="radiogroup" aria-label="What do you run?" className="grid grid-cols-2 gap-3">
        {(
          [
            ["clinic", "A clinic", "Doctors see patients", Building2],
            ["lab", "Pathology Lab", "Tests & home visits", FlaskConical],
          ] as const
        ).map(([kind, title, hint, Icon]) => {
          const on = value.kind === kind;
          return (
            <button
              key={kind}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange({ ...value, kind })}
              className={cn(
                "flex items-center gap-3 rounded-xl border bg-card p-3 text-left transition-[border-color,box-shadow]",
                on ? "border-primary shadow-[0_0_0_3px] shadow-primary/10" : "border-border hover:border-foreground/20",
              )}
            >
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                <Icon className="size-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{title}</span>
                <span className="block text-[11px] leading-snug text-muted-foreground">{hint}</span>
              </span>
            </button>
          );
        })}
      </div>

      <OutlinedField
        id="reg-clinic"
        label={value.kind === "lab" ? "Pathology Lab name" : "Clinic name"}
        valid={value.clinicName.trim().length >= 2 && !nameIssue && slugCheck.state !== "checking"}
        error={shown("clinicName") ?? (nameIssue ? (value.kind === "lab" ? nameIssue.replace(/clinic/g, "Pathology Lab") : nameIssue) : undefined)}
        hint={
          value.slug.length >= 2 ? (
            <span className="flex flex-wrap items-center gap-1.5" aria-live="polite">
              {slugCheck.state === "checking" ? (
                <>
                  <Loader2 className="size-3 animate-spin" aria-hidden /> Reserving your WhatsApp booking code…
                </>
              ) : (
                <>
                  <MessageCircle className="size-3.5 text-[#1fa855]" aria-hidden />
                  Patients book on WhatsApp by sending <b className="font-mono text-primary">BOOK {bookingCode}</b>
                </>
              )}
            </span>
          ) : undefined
        }
      >
        <OutlinedInput
          id="reg-clinic"
          value={value.clinicName}
          placeholder={value.kind === "lab" ? "Greenfield Diagnostics" : "Greenfield Clinic"}
          autoComplete="organization"
          autoFocus
          maxLength={120}
          aria-invalid={Boolean(shown("clinicName") ?? nameIssue)}
          onBlur={() => value.clinicName && setTouched((prev) => ({ ...prev, clinicName: true }))}
          onChange={(event) => {
            const clinicName = event.target.value;
            onChange({ ...value, clinicName, slug: slugify(clinicName) });
          }}
          required
        />
      </OutlinedField>

      {value.kind === "clinic" ? (
        <OutlinedField id="reg-specialty" label="Specialties" multiline hint="Pick all that apply, or type your own and press Enter. Your tools are set up from this.">
          <div className="w-full">
            <SpecialtyPicker
              value={value.specialty}
              onChange={(specialty) => onChange({ ...value, specialty })}
              inputId="reg-specialty"
              showHint={false}
              inputClassName="min-h-[32px] border-0 bg-transparent p-0 py-0"
            />
          </div>
        </OutlinedField>
      ) : null}

      <OutlinedField
        id="reg-phone"
        label="Clinic mobile number"
        leading={<IndiaPrefix />}
        valid={phoneCheck.state === "free"}
        error={
          phoneCheck.state === "taken" ? (
            <>
              This number already has a ClinicTurn clinic.{" "}
              <Link className="font-semibold underline" href="/login">
                Sign in
              </Link>
            </>
          ) : (
            shown("phone")
          )
        }
        hint={<FieldHint check={phoneCheck.state === "free" ? phoneCheck : undefined} hint="Shown to patients. One free trial per mobile number." />}
      >
        <OutlinedInput
          id="reg-phone"
          value={value.phone}
          valid={phoneCheck.state === "free" && phoneDigits.length === 10}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="98765 43210"
          aria-describedby={shown("phone") || phoneCheck.state === "taken" ? "reg-phone-error" : "reg-phone-hint"}
          aria-invalid={Boolean(shown("phone")) || phoneCheck.state === "taken"}
          aria-label="Clinic mobile number, India +91"
          onBlur={() => value.phone && setTouched((prev) => ({ ...prev, phone: true }))}
          onChange={(event) => onChange({ ...value, phone: normalizeIndianMobile(event.target.value) })}
          required
        />
      </OutlinedField>
    </fieldset>
  );
}
