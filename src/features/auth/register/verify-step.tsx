"use client";

import { AUTH_FIELD } from "../auth-frame";

/** Step 3: the emailed code, typed here. The email's link works too, on any device. */
export function VerifyStep({
  email,
  code,
  onCode,
  cooldown,
  resending,
  onResend,
  onChangeEmail,
  notice,
  devCode,
}: {
  email: string;
  code: string;
  onCode: (code: string) => void;
  cooldown: number;
  resending: boolean;
  onResend: () => void;
  onChangeEmail: () => void;
  notice: string;
  devCode?: string;
}) {
  return (
    <fieldset className="auth-fieldset">
      <legend className="sr-only">Confirm your email</legend>
      <p className="text-[13px] leading-relaxed text-[#5b7482]">
        We sent a 6-digit code to <b className="text-[#183746]">{email}</b>. It works for 15 minutes.
      </p>
      <div>
        <label htmlFor="reg-code">Code from the email</label>
        <input
          id="reg-code"
          className={`${AUTH_FIELD} text-center font-mono text-[22px] tracking-[0.5em] placeholder:tracking-[0.3em]`}
          value={code}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="••••••"
          autoFocus
          onChange={(event) => onCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
          required
        />
      </div>
      {notice ? (
        <p className="text-[12px] text-[#0f766e]" aria-live="polite">
          {notice}
        </p>
      ) : null}
      {devCode ? (
        <p className="rounded-lg border border-dashed border-[#c7dde4] bg-[#f6fbfc] px-3 py-2 text-[11px] text-[#5b7482]">
          Local development (no mail provider): the code is <b className="font-mono">{devCode}</b>.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <button
          type="button"
          className="font-semibold text-[#07858d] disabled:cursor-not-allowed disabled:text-[#9aabb4]"
          disabled={cooldown > 0 || resending}
          onClick={onResend}
        >
          {resending ? "Sending…" : cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
        </button>
        <button type="button" className="text-[#5b7482] underline" onClick={onChangeEmail}>
          Wrong email? Change it
        </button>
      </div>
      <p className="auth-register-hint">Not in your inbox? Check Spam or Promotions.</p>
    </fieldset>
  );
}
