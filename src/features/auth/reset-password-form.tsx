"use client";

import { PasswordRules, passwordIssue } from "@/components/ui/password-rules";
import { deskEntryPath, resetPassword, sessionQuery } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { authButtonClass, PasswordField } from "@/components/ui/outlined-field";
import { AuthAlert, AuthFrame, AuthHeading } from "./auth-frame";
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
      <AuthHeading title="New password" lead="Choose a new password for your owner or doctor login. This signs you in and ends other sessions." />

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
          className="mt-8 flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            setError("");
            mutation.mutate();
          }}
        >
          <div>
            <PasswordField id="new-password" label="New password" value={password} onChange={setPassword} autoComplete="new-password" autoFocus />
            <PasswordRules password={password} className="mt-3" />
          </div>
          <PasswordField
            id="confirm-password"
            label="Re-enter password"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            valid={confirm.length > 0 && confirm === password}
            error={confirm.length > 0 && confirm !== password ? "The two passwords do not match." : undefined}
          />
          {error ? <AuthAlert>{error}</AuthAlert> : null}
          <button type="submit" className={authButtonClass} disabled={mutation.isPending || !password || confirm !== password}>
            {mutation.isPending ? "Updating…" : "Save and sign in"}
          </button>
        </form>
      )}
    </AuthFrame>
  );
}
