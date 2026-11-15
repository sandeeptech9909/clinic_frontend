"use client";

import { PasswordRules, passwordIssue } from "@/components/ui/password-rules";
import { deskEntryPath, resetPassword, sessionQuery } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { AUTH_BTN, AUTH_FIELD, AuthFrame } from "./auth-frame";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

export function ResetPasswordForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: () => {
      if (password !== confirm) throw new ApiError("New passwords do not match", 400);
      const issue = passwordIssue(password);
      if (issue) throw new ApiError(`Password needs: ${issue.toLowerCase()}`, 400);
      return resetPassword(token, password);
    },
    onSuccess: async (result) => {
      if (result.staff.role === "superadmin") {
        router.replace("/login");
        return;
      }
      setToken(result.token);
      queryClient.clear();
      const session = await queryClient.fetchQuery(sessionQuery);
      router.replace(deskEntryPath(session));
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not reset the password"),
  });

  return (
    <AuthFrame>
      <h1 className="text-[32px] font-semibold leading-tight tracking-tight">New password</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Choose a new password for your owner or doctor login. This signs you in and ends other sessions.
      </p>

      {!token ? (
        <p className="mt-8 text-sm text-muted-foreground">
          This reset link is missing. Request a new one from{" "}
          <Link href="/forgot-password" className="font-medium text-foreground hover:underline">
            forgot password
          </Link>
          .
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
            <label htmlFor="new-password" className="mb-2 block text-sm text-muted-foreground">New password</label>
            <input
              className={AUTH_FIELD}
              type="password"
              minLength={8}
              autoComplete="new-password"
              id="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <PasswordRules password={password} className="mt-3" />
          </div>
          <div>
            <label htmlFor="confirm-password" className="mb-2 block text-sm text-muted-foreground">Confirm password</label>
            <input
              className={AUTH_FIELD}
              type="password"
              minLength={8}
              autoComplete="new-password"
              id="confirm-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              required
            />
          </div>
          {error ? <p role="alert" className="text-xs font-medium text-destructive">{error}</p> : null}
          <button type="submit" className={AUTH_BTN} disabled={mutation.isPending}>
            {mutation.isPending ? "Updating…" : "Save and sign in"}
          </button>
        </form>
      )}
    </AuthFrame>
  );
}
