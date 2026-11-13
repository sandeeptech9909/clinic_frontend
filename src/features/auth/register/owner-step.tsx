"use client";

import { AUTH_FIELD } from "../auth-frame";
import type { OwnerDetails } from "./register-model";

/** Step 2: the person. Their email becomes the owner login, so it is proven in the next step. */
export function OwnerStep({ value, onChange }: { value: OwnerDetails; onChange: (next: OwnerDetails) => void }) {
  return (
    <fieldset className="auth-fieldset">
      <legend className="sr-only">About you</legend>
      <div className="auth-field-grid">
        <div>
          <label htmlFor="reg-first-name">First name</label>
          <input
            id="reg-first-name"
            className={AUTH_FIELD}
            value={value.firstName}
            autoComplete="given-name"
            placeholder="e.g. Asha"
            autoFocus
            onChange={(event) => onChange({ ...value, firstName: event.target.value })}
            required
          />
        </div>
        <div>
          <label htmlFor="reg-last-name">Last name</label>
          <input
            id="reg-last-name"
            className={AUTH_FIELD}
            value={value.lastName}
            autoComplete="family-name"
            placeholder="e.g. Mehta"
            onChange={(event) => onChange({ ...value, lastName: event.target.value })}
            required
          />
        </div>
      </div>
      <div>
        <label htmlFor="reg-email">Work email</label>
        <input
          id="reg-email"
          className={AUTH_FIELD}
          value={value.ownerEmail}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@clinic.com"
          aria-describedby="reg-email-hint"
          onChange={(event) => onChange({ ...value, ownerEmail: event.target.value })}
          required
        />
        <p id="reg-email-hint" className="auth-register-hint">
          This is your sign-in. We will email a 6-digit code to confirm it.
        </p>
      </div>
    </fieldset>
  );
}
