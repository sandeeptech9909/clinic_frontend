"use client";

import { sessionQuery, setupPassword, verifyClinicEmail } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AUTH_BTN, AUTH_FIELD, AuthFrame } from "./auth-frame";

const PASSWORD_RULES = [
  { label: "8 or more characters", test: (value: string) => value.length >= 8 && value.length <= 128 },
  { label: "One lowercase letter", test: (value: string) => /[a-z]/.test(value) },
  { label: "One uppercase letter", test: (value: string) => /[A-Z]/.test(value) },
  { label: "One number", test: (value: string) => /[0-9]/.test(value) },
  { label: "One symbol, such as ! or @", test: (value: string) => /[^A-Za-z0-9]/.test(value) },
] as const;

function passwordIssue(password: string) {
  return PASSWORD_RULES.find((rule) => !rule.test(password))?.label ?? null;
}

export function VerifyEmailForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const ready = passwordIssue(password) === null && password === confirm;

  const save = useMutation({
    mutationFn: async () => {
      const result = await verifyClinicEmail(token, password);
      if ("passwordRequired" in result) return setupPassword(result.setupToken, password);
      return result;
    },
    onSuccess: async (result) => {
      setToken(result.token);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      router.replace("/app");
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not verify that email."),
  });

  return (
    <AuthFrame>
      <h1 className="text-[32px] font-semibold leading-tight tracking-tight">Verify your clinic.</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        This link confirms the clinic email. Choose the password that opens the desk.
      </p>
      {!token ? (
        <p className="mt-8 text-sm text-muted-foreground">This verification link is incomplete. Open the link from the clinic email again.</p>
      ) : (
        <form
          className="mt-8 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setError("");
            const issue = passwordIssue(password);
            if (issue) return setError(`Password needs: ${issue}.`);
            if (password !== confirm) return setError("Passwords do not match.");
            save.mutate();
          }}
        >
          <div>
            <label htmlFor="verify-password" className="mb-2 block text-sm text-muted-foreground">Password</label>
            <div className="relative">
              <input
                id="verify-password"
                className={`${AUTH_FIELD} pr-12`}
                type={show ? "text" : "password"}
                value={password}
                autoComplete="new-password"
                placeholder="Clinic@2026"
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button type="button" className="auth-password-button" onClick={() => setShow((current) => !current)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <ul className="mt-3 space-y-1 text-xs" aria-label="Password format">
              {PASSWORD_RULES.map((rule) => {
                const ok = rule.test(password);
                return (
                  <li key={rule.label} className={ok ? "text-[#0f766e]" : "text-muted-foreground"}>
                    {ok ? "✓" : "•"} {rule.label}
                  </li>
                );
              })}
            </ul>
          </div>
          <div>
            <label htmlFor="verify-confirm" className="mb-2 block text-sm text-muted-foreground">Confirm password</label>
            <input
              id="verify-confirm"
              className={AUTH_FIELD}
              type={show ? "text" : "password"}
              value={confirm}
              autoComplete="new-password"
              placeholder="Re-enter the password"
              onChange={(event) => setConfirm(event.target.value)}
              required
            />
          </div>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <button className={AUTH_BTN} type="submit" disabled={save.isPending || !ready}>
            {save.isPending ? "Verifying…" : "Verify and open the clinic"}
          </button>
        </form>
      )}
      <p className="auth-switch">Already set a password? <Link href="/login">Sign in</Link></p>
    </AuthFrame>
  );
}
