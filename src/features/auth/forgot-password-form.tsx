"use client";

import { requestPasswordReset } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { AuthFrame, AUTH_BTN, AUTH_FIELD } from "./auth-frame";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

export function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState(() => searchParams.get("email")?.trim().toLowerCase() ?? "");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: () => requestPasswordReset(email.trim().toLowerCase()),
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not send the reset email"),
  });

  const receptionBlocked =
    error.toLowerCase().includes("reception") || error.toLowerCase().includes("clinic owner");

  return (
    <AuthFrame>
      <h1 className="text-[32px] font-semibold leading-tight tracking-tight">Forgot password</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Owners and doctors can email themselves a reset link. Reception logins are reset only by the clinic owner
        from Team.
      </p>

      {mutation.isSuccess ? (
        <div className="mt-8 space-y-3">
          <p className="rounded-lg bg-muted px-4 py-3 text-sm">
            If that email belongs to an owner or doctor account, the reset link is on its way. Check your inbox and
            spam folder.
          </p>
          <p className="text-center text-sm text-muted-foreground">
            <Link href="/login" className="font-medium text-foreground hover:underline">
              Back to log in
            </Link>
          </p>
        </div>
      ) : (
        <form
          className="mt-8 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setError("");
            const trimmed = email.trim();
            if (!trimmed) {
              setError("Enter your work email.");
              return;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
              setError("Enter a valid email address.");
              return;
            }
            mutation.mutate();
          }}
        >
          <div>
            <label htmlFor="reset-email" className="mb-2 block text-sm text-muted-foreground">
              Work email
            </label>
            <input
              className={AUTH_FIELD}
              type="email"
              autoComplete="username"
              id="reset-email"
              value={email}
              placeholder="you@clinic.com"
              onChange={(event) => {
                setEmail(event.target.value);
                setError("");
              }}
              required
            />
          </div>
          {error ? (
            <div role="alert" className="rounded-lg bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive">
              {error}
              {receptionBlocked ? (
                <p className="mt-1.5 font-normal text-muted-foreground">
                  Ask the clinic owner to open <strong className="text-foreground">Team → Reception</strong> and tap{" "}
                  <strong className="text-foreground">Reset login</strong>.
                </p>
              ) : null}
            </div>
          ) : null}
          <button type="submit" className={AUTH_BTN} disabled={mutation.isPending}>
            {mutation.isPending ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}

      {!mutation.isSuccess ? (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Remembered it?{" "}
          <Link href="/login" className="font-medium text-foreground hover:underline">
            Back to log in
          </Link>
        </p>
      ) : null}
    </AuthFrame>
  );
}
