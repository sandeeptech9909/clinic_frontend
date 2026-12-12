"use client";

import { OutlinedField, OutlinedInput } from "@/components/ui/outlined-field";
import { emailProblem, emailSuggestion, nameProblem } from "@/lib/signup-checks";
import { useState } from "react";
import { ownerFieldErrors, ownerFullName, type OwnerDetails } from "./register-model";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Step 2: the person. Their email becomes the owner login, so it is proven in the next step. */
export function OwnerStep({
  value,
  onChange,
  showAll = false,
}: {
  value: OwnerDetails;
  onChange: (next: OwnerDetails) => void;
  /** The button was pressed: show every box's problem, not only the ones already left. */
  showAll?: boolean;
}) {
  const [touched, setTouched] = useState({ firstName: false, lastName: false, ownerEmail: false });
  const fieldErrors = ownerFieldErrors(value);
  const shown = (field: keyof typeof touched) => (touched[field] || showAll ? fieldErrors[field] : undefined);
  const leave = (field: keyof typeof touched) => () => {
    if (value[field].trim() || showAll) setTouched((prev) => ({ ...prev, [field]: true }));
  };
  const typed = value.ownerEmail.trim();
  const emailShaped = EMAIL.test(typed);
  // Throwaway inbox: refused. A known typo: offered as one tap, never changed silently.
  const emailIssue = emailShaped ? emailProblem(typed) : null;
  const suggestion = emailShaped && !emailIssue ? emailSuggestion(typed) : null;
  const emailOk = emailShaped && !emailIssue && !suggestion;
  const fullName = ownerFullName(value);
  const nameIssue = value.firstName.trim() && value.lastName.trim() ? nameProblem(fullName, "person") : null;
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0 [@media(max-height:860px)]:gap-4">
      <legend className="sr-only">About you</legend>
      <div className="grid gap-5 sm:grid-cols-2">
        <OutlinedField id="reg-first-name" label="First name" error={shown("firstName")}>
          <OutlinedInput
            id="reg-first-name"
            value={value.firstName}
            autoComplete="given-name"
            placeholder="Asha"
            autoFocus
            maxLength={60}
            aria-invalid={Boolean(shown("firstName"))}
            onBlur={leave("firstName")}
            onChange={(event) => onChange({ ...value, firstName: event.target.value })}
            required
          />
        </OutlinedField>
        <OutlinedField id="reg-last-name" label="Last name" error={shown("lastName") ?? nameIssue ?? undefined}>
          <OutlinedInput
            id="reg-last-name"
            value={value.lastName}
            autoComplete="family-name"
            placeholder="Mehta"
            maxLength={60}
            aria-invalid={Boolean(shown("lastName") ?? nameIssue)}
            onBlur={leave("lastName")}
            onChange={(event) => onChange({ ...value, lastName: event.target.value })}
            required
          />
        </OutlinedField>
      </div>
      <OutlinedField
        id="reg-email"
        label="Work email"
        valid={emailOk}
        error={shown("ownerEmail") ?? emailIssue ?? undefined}
        hint={
          suggestion ? (
            <span className="flex flex-wrap items-center gap-1.5 font-medium text-warning">
              Did you mean
              <button
                type="button"
                onClick={() => onChange({ ...value, ownerEmail: suggestion })}
                className="rounded-md bg-warning/10 px-1.5 py-0.5 font-semibold text-foreground underline-offset-2 hover:underline"
              >
                {suggestion}
              </button>
              ?
            </span>
          ) : (
            "This is your sign-in. We email a 6-digit code to confirm it."
          )
        }
      >
        <OutlinedInput
          id="reg-email"
          value={value.ownerEmail}
          valid={emailOk}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@clinic.com"
          aria-describedby={shown("ownerEmail") ?? emailIssue ? "reg-email-error" : "reg-email-hint"}
          aria-invalid={Boolean(shown("ownerEmail") ?? emailIssue)}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          onBlur={() => {
            // Trim what a paste left behind, then check it.
            if (value.ownerEmail !== value.ownerEmail.trim()) onChange({ ...value, ownerEmail: value.ownerEmail.trim() });
            leave("ownerEmail")();
          }}
          onChange={(event) => onChange({ ...value, ownerEmail: event.target.value })}
          required
        />
      </OutlinedField>
    </fieldset>
  );
}
