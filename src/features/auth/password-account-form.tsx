"use client";

import { Input, actionClass, labelClass } from "@/components/ui/field";
import { changePassword, requestPasswordReset } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { PasswordRules, passwordIssue } from "@/components/ui/password-rules";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { Check, Eye, EyeOff, Loader2, Mail } from "lucide-react";
import { useState } from "react";

type PasswordAccountFormProps = {
  email: string;
  className?: string;
  /** Compact layout for embedding under doctor profile / settings. */
  compact?: boolean;
};

/**
 * Owner and doctor can change password here, or email themselves a reset link
 * when they forgot the current one. Reception cannot — owner resets from Team.
 */
export function PasswordAccountForm({ email, className, compact }: PasswordAccountFormProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  // One eye shows or hides all three, so the new password can be checked against its confirmation.
  const [shown, setShown] = useState(false);

  const passwordChange = useMutation({
    mutationFn: () => {
      if (nextPassword !== confirmPassword) throw new ApiError("New passwords do not match", 400);
      const issue = passwordIssue(nextPassword);
      if (issue) throw new ApiError(`New password needs: ${issue.toLowerCase()}`, 400);
      return changePassword(currentPassword, nextPassword);
    },
    onSuccess: (result) => {
      setToken(result.token);
      setCurrentPassword("");
      setNextPassword("");
      setConfirmPassword("");
      setPasswordSaved(true);
      setTimeout(() => setPasswordSaved(false), 3000);
    },
  });

  const forgot = useMutation({
    mutationFn: () => requestPasswordReset(email.trim().toLowerCase()),
    onSuccess: () => {
      setResetSent(true);
      setTimeout(() => setResetSent(false), 8000);
    },
  });

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="rounded-xl border border-border/70 bg-muted/20 px-3 py-2">
        <p className="text-[11px] font-semibold text-muted-foreground">Login email</p>
        <p className="truncate text-xs font-semibold text-foreground" title={email}>{email}</p>
      </div>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          passwordChange.mutate();
        }}
      >
        <label className={labelClass}>
          Current password
          <PasswordInput
            autoComplete="current-password"
            value={currentPassword}
            onChange={setCurrentPassword}
            shown={shown}
            onToggle={() => setShown((value) => !value)}
          />
        </label>
        <label className={labelClass}>
          New password
          <PasswordInput
            autoComplete="new-password"
            value={nextPassword}
            onChange={setNextPassword}
            shown={shown}
            onToggle={() => setShown((value) => !value)}
          />
          {nextPassword ? <PasswordRules password={nextPassword} className="mt-1 font-normal" /> : null}
        </label>
        <label className={labelClass}>
          Confirm new password
          <PasswordInput
            autoComplete="new-password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            shown={shown}
            onToggle={() => setShown((value) => !value)}
          />
        </label>
        {passwordChange.error ? (
          <p className="text-xs font-medium text-destructive">
            {passwordChange.error instanceof ApiError
              ? passwordChange.error.message
              : "Could not change password"}
          </p>
        ) : null}
        {passwordSaved ? (
          <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
            <Check className="size-3.5" />
            Password updated
          </p>
        ) : null}
        <Button
          type="submit"
          className={cn(actionClass, "self-start font-semibold", compact ? "text-xs" : "text-xs")}
          disabled={passwordChange.isPending}
        >
          {passwordChange.isPending ? (
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className="size-3.5 animate-spin" />
              Updating…
            </span>
          ) : (
            "Update password"
          )}
        </Button>
      </form>

      <div className="rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5">
        <p className="text-xs font-semibold text-foreground">Forgot current password?</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          We email a reset link to <span className="font-medium text-foreground">{email}</span>. Other devices stay signed
          in until you finish the reset.
        </p>
        {forgot.error ? (
          <p className="mt-1.5 text-xs font-medium text-destructive">
            {forgot.error instanceof ApiError ? forgot.error.message : "Could not send the reset email"}
          </p>
        ) : null}
        {resetSent ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-success">
            <Check className="size-3.5" />
            Reset link sent — check your inbox
          </p>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="mt-2 h-8 gap-1.5 text-xs font-semibold"
            disabled={forgot.isPending || !email.trim()}
            onClick={() => forgot.mutate()}
          >
            {forgot.isPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Mail className="size-3.5" />
            )}
            {forgot.isPending ? "Sending…" : "Email me a reset link"}
          </Button>
        )}
      </div>
    </div>
  );
}

function PasswordInput({
  value,
  onChange,
  autoComplete,
  shown,
  onToggle,
}: {
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  shown: boolean;
  onToggle: () => void;
}) {
  return (
    <span className="relative block">
      <Input
        type={shown ? "text" : "password"}
        autoComplete={autoComplete}
        minLength={autoComplete === "new-password" ? 8 : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="pr-10"
        required
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={shown ? "Hide passwords" : "Show passwords"}
        aria-pressed={shown}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground"
      >
        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </span>
  );
}
