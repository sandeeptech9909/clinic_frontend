"use client";

import { OutlinedField, OutlinedInput } from "@/components/ui/outlined-field";
import { emailProblem, emailSuggestion, nameProblem } from "@/lib/signup-checks";
import { ownerFullName, type OwnerDetails } from "./register-model";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Step 2: the person. Their email becomes the owner login, so it is proven in the next step. */
export function OwnerStep({ value, onChange }: { value: OwnerDetails; onChange: (next: OwnerDetails) => void }) {
  const typed = value.ownerEmail.trim();
  const emailShaped = EMAIL.test(typed);
  // Throwaway inbox: refused. A known typo: offered as one tap, never changed silently.
  const emailIssue = emailShaped ? emailProblem(typed) : null;
  const suggestion = emailShaped && !emailIssue ? emailSuggestion(typed) : null;
  const emailOk = emailShaped && !emailIssue && !suggestion;
  const fullName = ownerFullName(value);
  const nameIssue = value.firstName.trim() && value.lastName.trim() ? nameProblem(fullName, "person") : null;
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
      <legend className="sr-only">About you</legend>
      <div className="grid gap-5 sm:grid-cols-2">
        <OutlinedField id="reg-first-name" label="First name">
          <OutlinedInput
            id="reg-first-name"
            value={value.firstName}
            autoComplete="given-name"
            placeholder="Asha"
            autoFocus
            onChange={(event) => onChange({ ...value, firstName: event.target.value })}
            required
          />
        </OutlinedField>
        <OutlinedField id="reg-last-name" label="Last name" error={nameIssue ?? undefined}>
          <OutlinedInput
            id="reg-last-name"
            value={value.lastName}
            autoComplete="family-name"
            placeholder="Mehta"
            onChange={(event) => onChange({ ...value, lastName: event.target.value })}
            required
          />
        </OutlinedField>
      </div>
      <OutlinedField
        id="reg-email"
        label="Work email"
        valid={emailOk}
        error={emailIssue ?? undefined}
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
          aria-describedby="reg-email-hint"
          onChange={(event) => onChange({ ...value, ownerEmail: event.target.value })}
          required
        />
      </OutlinedField>
    </fieldset>
  );
}
