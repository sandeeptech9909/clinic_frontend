"use client";

import { PasswordField } from "@/components/ui/outlined-field";
import { PASSWORD_RULES } from "@/components/ui/password-rules";
import { cn } from "@/lib/utils";
import { Check, KeyRound } from "lucide-react";

const STRENGTH = [
  { label: "Too weak", bar: "bg-destructive/70", text: "text-destructive" },
  { label: "Weak", bar: "bg-warning/80", text: "text-warning" },
  { label: "Almost there", bar: "bg-chart-4", text: "text-warning" },
  { label: "Strong", bar: "bg-success", text: "text-success" },
] as const;

/** 0–3 from how many rules pass, with a bonus for length. */
function strengthOf(password: string) {
  if (!password) return null;
  const passed = PASSWORD_RULES.filter((rule) => rule.test(password)).length;
  if (passed === PASSWORD_RULES.length) return password.length >= 12 ? 3 : 2;
  return passed >= 3 ? 1 : 0;
}

/**
 * Step 4: the owner's own password. One field with show/hide instead of typing it twice; the
 * rules tick off as they type, and the button only works once every rule is met.
 */
export function PasswordStep({
  email,
  password,
  onPassword,
  confirm,
  onConfirm,
}: {
  email: string;
  password: string;
  onPassword: (value: string) => void;
  confirm: string;
  onConfirm: (value: string) => void;
}) {
  const mismatch = confirm.length > 0 && confirm !== password;
  const matched = confirm.length > 0 && confirm === password;
  const strength = strengthOf(password);
  const level = strength === null ? null : STRENGTH[strength];

  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
      <legend className="sr-only">Choose a password</legend>
      <div className="flex items-start gap-3 rounded-2xl border border-primary/15 bg-primary/5 p-4 text-[13px] leading-relaxed text-muted-foreground">
        <KeyRound className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <p>
          You will sign in with <b className="break-all text-foreground">{email}</b> and this password.
        </p>
      </div>

      <div>
        <PasswordField id="reg-password" label="Password" value={password} onChange={onPassword} autoComplete="new-password" autoFocus describedBy="reg-password-rules" />

        <div className="mt-4 flex items-center gap-3" aria-live="polite">
          <div className="grid flex-1 grid-cols-4 gap-1.5" aria-hidden>
            {STRENGTH.map((step, index) => (
              <span key={step.label} className={cn("h-1.5 rounded-full transition-colors", strength !== null && index <= strength ? level?.bar : "bg-border")} />
            ))}
          </div>
          <span className={cn("min-w-[84px] text-right text-xs font-semibold", level?.text ?? "text-muted-foreground")}>{level?.label ?? "Strength"}</span>
        </div>

        <ul id="reg-password-rules" className="mt-4 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2" aria-label="Password needs">
          {PASSWORD_RULES.map((rule) => {
            const ok = rule.test(password);
            return (
              <li key={rule.label} className={cn("flex items-center gap-2 text-[13px] transition-colors", ok ? "text-success" : "text-muted-foreground")}>
                <span className={cn("grid size-[18px] shrink-0 place-items-center rounded-full border", ok ? "border-success bg-success text-white" : "border-border")} aria-hidden>
                  {ok ? <Check className="size-3" strokeWidth={3} /> : null}
                </span>
                {rule.label}
                <span className="sr-only">{ok ? "(done)" : "(missing)"}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <PasswordField
        id="reg-password-confirm"
        label="Re-enter password"
        value={confirm}
        onChange={onConfirm}
        autoComplete="new-password"
        valid={matched}
        error={mismatch ? "The two passwords do not match." : undefined}
        hint={matched ? <span className="font-medium text-success">Passwords match</span> : "Type the same password again."}
      />
    </fieldset>
  );
}
