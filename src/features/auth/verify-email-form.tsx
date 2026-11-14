"use client";

import { deskEntryPath, sessionQuery, setupPassword, verifyClinicEmail } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AUTH_BTN, AUTH_FIELD, AuthFrame } from "./auth-frame";
import { PasswordRules, passwordIssue } from "@/components/ui/password-rules";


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
      queryClient.clear();
      const session = await queryClient.fetchQuery(sessionQuery);
      if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      // Self-serve: plan step first. Admin invite: straight to the desk.
      router.replace(deskEntryPath(session));
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not verify that email."),
  });

  return (
    <AuthFrame>
      <h1 className="text-[32px] font-semibold leading-tight tracking-tight">Verify your clinic.</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        This link confirms the clinic email. Choose a password, then finish your plan before the desk opens.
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
            <PasswordRules password={password} className="mt-3" />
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
            {save.isPending ? "Verifying…" : "Verify and continue"}
          </button>
        </form>
      )}
      <p className="auth-switch">Already set a password? <Link href="/login">Sign in</Link></p>
    </AuthFrame>
  );
}
