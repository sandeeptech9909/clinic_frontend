"use client";

import { requestPasswordReset } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { authButtonClass, OutlinedField, OutlinedInput } from "@/components/ui/outlined-field";
import { AuthAlert, AuthFrame, AuthHeading } from "./auth-frame";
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
      <AuthHeading title="Forgot password" lead="Owners and doctors can email themselves a reset link. Reception logins are reset only by the clinic owner from Team." />

      {mutation.isSuccess ? (
        <div className="mt-8 space-y-3">
          <p className="rounded-xl border border-success/25 bg-success/6 px-4 py-3 text-sm">
            If that email belongs to an owner or doctor account, the reset link is on its way. Check your inbox and
            spam folder.
          </p>
          <p className="text-center text-sm text-muted-foreground">
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Back to log in
            </Link>
          </p>
        </div>
      ) : (
        <form
          className="mt-8 flex flex-col gap-5"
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
          <OutlinedField id="reset-email" label="Work email">
            <OutlinedInput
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
          </OutlinedField>
          {error ? (
            <AuthAlert>
              {error}
              {receptionBlocked ? (
                <p className="mt-1.5 font-normal text-muted-foreground">
                  Ask the clinic owner to open <strong className="text-foreground">Team → Reception</strong> and tap{" "}
                  <strong className="text-foreground">Reset login</strong>.
                </p>
              ) : null}
            </AuthAlert>
          ) : null}
          <button type="submit" className={authButtonClass} disabled={mutation.isPending}>
            {mutation.isPending ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}

      {!mutation.isSuccess ? (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Remembered it?{" "}
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Back to log in
          </Link>
        </p>
      ) : null}
    </AuthFrame>
  );
}
