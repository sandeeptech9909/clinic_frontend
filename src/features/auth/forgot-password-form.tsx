"use client";

import { requestPasswordReset } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { AuthFrame, AUTH_BTN, AUTH_FIELD } from "./auth-frame";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: () => requestPasswordReset(email.trim().toLowerCase()),
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not send the reset email"),
  });

  return (
    <AuthFrame>
      <h1 className="text-[32px] font-semibold leading-tight tracking-tight">Forgot Password</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Enter your staff email. If an account exists, we send a reset link.
      </p>

      {mutation.isSuccess ? (
        <p className="mt-8 rounded-lg bg-muted px-4 py-3 text-sm">
          If that email is on a clinic account, the reset link is on its way.
        </p>
      ) : (
        <form
          className="mt-8 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setError("");
            mutation.mutate();
          }}
        >
          <div>
            <label htmlFor="reset-email" className="mb-2 block text-sm text-muted-foreground">Email</label>
            <input
              className={AUTH_FIELD}
              type="email"
              autoComplete="username"
              id="reset-email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
          {error ? <p role="alert" className="text-xs font-medium text-destructive">{error}</p> : null}
          <button type="submit" className={AUTH_BTN} disabled={mutation.isPending}>
            {mutation.isPending ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-foreground hover:underline">
          Back to log in.
        </Link>
      </p>
    </AuthFrame>
  );
}
