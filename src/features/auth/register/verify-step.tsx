"use client";

import { cn } from "@/lib/utils";
import { MailCheck } from "lucide-react";
import { useRef } from "react";

/** Step 3: the 6-digit code from the email, typed into six boxes. */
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
  channel = "email",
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
  /** Where the code went: the owner's email, or the clinic mobile on WhatsApp. */
  channel?: "email" | "whatsapp";
}) {
  const whatsapp = channel === "whatsapp";
  const input = useRef<HTMLInputElement>(null);
  const digits = code.padEnd(6, " ").split("").slice(0, 6);
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
      <legend className="sr-only">Confirm your email</legend>
      <div className="flex items-start gap-3 rounded-2xl border border-primary/15 bg-primary/5 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-primary shadow-2xs">
          <MailCheck className="size-5" />
        </span>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          We sent a 6-digit code {whatsapp ? "on WhatsApp " : ""}to <b className="break-all text-foreground">{email}</b>. It works for {whatsapp ? 10 : 15} minutes.
        </p>
      </div>

      <div>
        <label htmlFor={whatsapp ? "reg-mobile-code" : "reg-code"} className="mb-2 block text-[13px] font-medium text-muted-foreground">
          {whatsapp ? "Code from WhatsApp" : "Code from the email"}
        </label>
        {/* One real input (paste, autofill, screen readers) drawn as six boxes. */}
        <div className="relative" onClick={() => input.current?.focus()}>
          <input
            ref={input}
            id={whatsapp ? "reg-mobile-code" : "reg-code"}
            value={code}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            onChange={(event) => onCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            className="peer absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
            required
          />
          <div className="grid grid-cols-6 gap-2 sm:gap-3" aria-hidden="true">
            {digits.map((digit, index) => {
              const active = index === Math.min(code.length, 5);
              return (
                <span
                  key={index}
                  className={cn(
                    "grid h-14 place-items-center rounded-xl border bg-card text-2xl font-semibold tabular-nums text-foreground transition-colors sm:h-16",
                    digit.trim() ? "border-primary/60" : "border-border",
                    active && "peer-focus:border-[1.5px] peer-focus:border-primary peer-focus:ring-4 peer-focus:ring-primary/10",
                  )}
                >
                  {digit.trim()}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {notice ? (
        <p className="text-[13px] font-medium text-primary" aria-live="polite">
          {notice}
        </p>
      ) : null}
      {devCode ? (
        <p className="rounded-xl border border-dashed border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          Local development: the code is <b className="font-mono text-foreground">{devCode}</b>.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <button type="button" className="font-semibold text-primary disabled:cursor-not-allowed disabled:text-muted-foreground" disabled={cooldown > 0 || resending} onClick={onResend}>
          {resending ? "Sending…" : cooldown > 0 ? `Send a new code in ${cooldown}s` : "Send a new code"}
        </button>
        {whatsapp ? null : (
          <button type="button" className="text-muted-foreground underline-offset-2 hover:underline" onClick={onChangeEmail}>
            Wrong email? Change it
          </button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {whatsapp ? "The code comes from the ClinicTurn WhatsApp number." : "Not in your inbox? Check Spam or Promotions."}
      </p>
    </fieldset>
  );
}
