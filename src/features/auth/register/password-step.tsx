"use client";

import { PASSWORD_RULES } from "@/components/ui/password-rules";
import { Check, Eye, EyeOff, KeyRound } from "lucide-react";
import { useState } from "react";
import { AUTH_FIELD } from "../auth-frame";

const STRENGTH = [
  { label: "Too weak", bar: "bg-[#e5a3a3]", text: "text-[#b54444]" },
  { label: "Weak", bar: "bg-[#e7b46a]", text: "text-[#a26b1c]" },
  { label: "Almost there", bar: "bg-[#d9c45a]", text: "text-[#8a7a1c]" },
  { label: "Strong", bar: "bg-[#14a38b]", text: "text-[#0f766e]" },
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
}: {
  email: string;
  password: string;
  onPassword: (value: string) => void;
}) {
  const [show, setShow] = useState(false);
  const strength = strengthOf(password);
  const level = strength === null ? null : STRENGTH[strength];

  return (
    <fieldset className="auth-fieldset">
      <legend className="sr-only">Choose a password</legend>
      <div className="flex items-start gap-2.5 rounded-xl border border-[#d7ebee] bg-[#f4fafb] px-3.5 py-3 text-[12px] leading-relaxed text-[#4e6978]">
        <KeyRound className="mt-0.5 size-4 shrink-0 text-[#0f766e]" aria-hidden />
        <p>
          You will sign in with <b className="text-[#183746]">{email}</b> and this password.
        </p>
      </div>

      <div>
        <label htmlFor="reg-password">Password</label>
        <div className="relative">
          <input
            id="reg-password"
            className={`${AUTH_FIELD} pr-12`}
            type={show ? "text" : "password"}
            value={password}
            autoComplete="new-password"
            autoFocus
            aria-describedby="reg-password-rules"
            onChange={(event) => onPassword(event.target.value)}
            required
          />
          <button
            type="button"
            className="auth-password-button"
            onClick={() => setShow((value) => !value)}
            aria-label={show ? "Hide password" : "Show password"}
            aria-pressed={show}
          >
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>

        <div className="mt-3 flex items-center gap-3" aria-live="polite">
          <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden>
            {STRENGTH.map((step, index) => (
              <span
                key={step.label}
                className={`h-1.5 rounded-full transition-colors ${strength !== null && index <= strength ? level?.bar : "bg-[#e3ecf0]"}`}
              />
            ))}
          </div>
          <span className={`min-w-[84px] text-right text-[11px] font-semibold ${level?.text ?? "text-[#9aabb4]"}`}>
            {level?.label ?? "Strength"}
          </span>
        </div>

        <ul id="reg-password-rules" className="mt-3 grid grid-cols-1 gap-x-3 gap-y-1.5 sm:grid-cols-2" aria-label="Password needs">
          {PASSWORD_RULES.map((rule) => {
            const ok = rule.test(password);
            return (
              <li
                key={rule.label}
                className={`flex items-center gap-1.5 text-[11.5px] transition-colors ${ok ? "text-[#0f766e]" : "text-[#8aa0ab]"}`}
              >
                <span
                  className={`grid size-4 shrink-0 place-items-center rounded-full border ${ok ? "border-[#0f766e] bg-[#0f766e] text-white" : "border-[#cfdde3]"}`}
                  aria-hidden
                >
                  {ok ? <Check className="size-2.5" strokeWidth={3} /> : null}
                </span>
                {rule.label}
                <span className="sr-only">{ok ? "(done)" : "(missing)"}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </fieldset>
  );
}
