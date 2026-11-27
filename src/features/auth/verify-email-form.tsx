"use client";

import { deskEntryPath, sessionQuery, setupPassword, verifyClinicEmail } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authButtonClass, PasswordField } from "@/components/ui/outlined-field";
import { AuthAlert, AuthFrame, AuthHeading } from "./auth-frame";
import { PasswordRules, passwordIssue } from "@/components/ui/password-rules";


export function VerifyEmailForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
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
      <AuthHeading title="Verify your clinic." lead="This link confirms the clinic email. Choose a password, then finish your plan before the desk opens." />
      {!token ? (
        <p className="mt-8 text-sm text-muted-foreground">This verification link is incomplete. Open the link from the clinic email again.</p>
      ) : (
        <form
          className="mt-8 flex flex-col gap-5"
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
            <PasswordField id="verify-password" label="Password" value={password} onChange={setPassword} autoComplete="new-password" />
            <PasswordRules password={password} className="mt-3" />
          </div>
          <PasswordField
            id="verify-confirm"
            label="Re-enter password"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            valid={confirm.length > 0 && confirm === password}
            error={confirm.length > 0 && confirm !== password ? "The two passwords do not match." : undefined}
          />
          {error ? <AuthAlert>{error}</AuthAlert> : null}
          <button className={authButtonClass} type="submit" disabled={save.isPending || !ready}>
            {save.isPending ? "Verifying…" : "Verify and continue"}
          </button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already set a password?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
