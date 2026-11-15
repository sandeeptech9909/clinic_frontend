"use client";

import { deskEntryPath, login, sessionQuery } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { landingUrl } from "@/lib/apps";
import { cn } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AUTH_BTN, AUTH_FIELD, AuthFrame } from "./auth-frame";
import { DevCredentialsHelper, type DevRoleCredential } from "./dev-credentials";

const REMEMBERED_EMAIL_KEY = "clinic-remembered-email";
const FIELD_ERROR =
  "!border-destructive bg-destructive/[0.04] focus:!border-destructive focus:!ring-destructive/20 hover:!border-destructive";

type FieldKey = "email" | "password" | "form";

type FieldErrors = Partial<Record<FieldKey, string>>;

function classifyLoginError(message: string): FieldErrors {
  const lower = message.toLowerCase();
  if (
    lower.includes("no account found for this email") ||
    lower.includes("email is not") ||
    lower.includes("unknown email") ||
    lower.includes("not registered")
  ) {
    return { email: "No account found for this email." };
  }
  if (lower.includes("password is wrong") || lower.includes("wrong password") || lower.includes("incorrect password")) {
    return { password: "Password is wrong." };
  }
  if (
    message.includes("Finish clinic setup") ||
    message.includes("Verify the clinic email") ||
    lower.includes("registration_pending")
  ) {
    return { form: "This clinic signup is not finished yet. Verify the email, then choose a password." };
  }
  if (
    lower.includes("trial has ended") ||
    lower.includes("plan period has ended") ||
    lower.includes("approve a paid plan") ||
    lower.includes("contact clinicturn admin")
  ) {
    return {
      form: "Your plan or trial has ended. Contact ClinicTurn admin to approve 1 month or 1 year — then you can sign in again.",
    };
  }
  if (lower.includes("removed") || lower.includes("suspended") || lower.includes("inactive") || lower.includes("archived")) {
    return { form: message };
  }
  if (lower.includes("reception logins need")) {
    return { form: message };
  }
  return { form: message };
}

export function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [finishEmail, setFinishEmail] = useState("");
  const [needsPlanHelp, setNeedsPlanHelp] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REMEMBERED_EMAIL_KEY);
      if (saved) {
        setEmail(saved);
        setRememberMe(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const clearField = (field: FieldKey) => {
    setErrors((prev) => {
      if (!prev[field] && !prev.form) return prev;
      const next = { ...prev };
      delete next[field];
      if (field !== "form") delete next.form;
      return next;
    });
  };

  const mutation = useMutation({
    mutationFn: () => login(email.trim().toLowerCase(), password),
    onSuccess: async (result) => {
      if (result.staff.role === "superadmin") {
        setFinishEmail("");
        setErrors({
          email: "No account found for this email.",
          password: undefined,
        });
        return;
      }
      try {
        if (rememberMe) window.localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim().toLowerCase());
        else window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      } catch {
        // ignore storage errors
      }
      setToken(result.token);
      // Queries that failed while signed out (401) must not greet the new session as errors.
      queryClient.clear();
      // Warm session cache before navigating so AuthGate does not flash a loader.
      const session = await queryClient.fetchQuery(sessionQuery);
      // Drop focus so the Enter that submitted login cannot activate Sign out on the desk.
      if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      router.replace(deskEntryPath(session));
    },
    onError: (reason) => {
      const message =
        reason instanceof ApiError ? reason.message : "Could not sign in. Check your email and password.";
      if (message.includes("Finish clinic setup") || message.includes("Verify the clinic email")) {
        setFinishEmail(email.trim().toLowerCase());
      } else {
        setFinishEmail("");
      }
      const lower = message.toLowerCase();
      setNeedsPlanHelp(
        lower.includes("trial has ended") ||
          lower.includes("plan period has ended") ||
          lower.includes("approve a paid plan") ||
          lower.includes("contact clinicturn admin"),
      );
      setErrors(classifyLoginError(message));
    },
  });

  const handleDevRoleSelect = (role: DevRoleCredential) => {
    setEmail(role.email);
    setPassword(role.password);
    setErrors({});
    setFinishEmail("");
    setNeedsPlanHelp(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFinishEmail("");
    setNeedsPlanHelp(false);
    const next: FieldErrors = {};
    const trimmed = email.trim();
    if (!trimmed) next.email = "Enter your work email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) next.email = "Enter a valid email address.";
    if (!password) next.password = "Enter your password.";
    if (next.email || next.password) {
      setErrors(next);
      return;
    }
    setErrors({});
    mutation.mutate();
  };

  const emailInvalid = Boolean(errors.email);
  const passwordInvalid = Boolean(errors.password);

  return (
    <AuthFrame>
      <h1 className="text-[32px] font-semibold leading-tight tracking-tight">Welcome back.</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your clinic day, right where you left it. Sign in to your workspace.
      </p>

      <form className="mt-8 space-y-4" onSubmit={handleSubmit} noValidate>
        <div>
          <label
            htmlFor="login-email"
            className={cn("mb-2 block text-sm", emailInvalid ? "font-semibold text-destructive" : "text-muted-foreground")}
          >
            Work email
          </label>
          <input
            className={cn(AUTH_FIELD, emailInvalid && FIELD_ERROR)}
            id="login-email"
            value={email}
            type="email"
            placeholder="you@clinic.com"
            autoComplete="username"
            aria-invalid={emailInvalid}
            aria-describedby={emailInvalid ? "login-email-error" : undefined}
            onChange={(e) => {
              setEmail(e.target.value);
              clearField("email");
            }}
            required
          />
          {errors.email ? (
            <p id="login-email-error" role="alert" className="mt-1.5 text-xs font-medium text-destructive">
              {errors.email}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="login-password"
            className={cn("mb-2 block text-sm", passwordInvalid ? "font-semibold text-destructive" : "text-muted-foreground")}
          >
            Password
          </label>
          <div className="relative">
            <input
              className={cn(AUTH_FIELD, "pr-12", passwordInvalid && FIELD_ERROR)}
              id="login-password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              value={password}
              autoComplete="current-password"
              aria-invalid={passwordInvalid}
              aria-describedby={passwordInvalid ? "login-password-error" : undefined}
              onChange={(e) => {
                setPassword(e.target.value);
                clearField("password");
              }}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="auth-password-button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {errors.password ? (
            <p id="login-password-error" role="alert" className="mt-1.5 text-xs font-medium text-destructive">
              {errors.password}
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="size-3.5 rounded border-border"
            />
            Remember my email
          </label>
          <Link
            href={
              email.trim()
                ? `/forgot-password?email=${encodeURIComponent(email.trim().toLowerCase())}`
                : "/forgot-password"
            }
            className="text-sm font-medium text-primary hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        {errors.form ? (
          <div role="alert" className="rounded-lg bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive">
            {errors.form}
            {finishEmail ? (
              <Link
                className="mt-2 block font-semibold text-foreground underline"
                href={`/register?resume=${encodeURIComponent(finishEmail)}`}
              >
                Continue on the registration page
              </Link>
            ) : null}
            {needsPlanHelp ? (
              <a
                className="mt-2 block font-semibold text-foreground underline"
                href={`${landingUrl().replace(/\/$/, "")}/#contact`}
                target="_blank"
                rel="noreferrer"
              >
                Contact ClinicTurn admin
              </a>
            ) : null}
          </div>
        ) : null}

        <button className={AUTH_BTN} type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Signing in…" : "Sign in to your workspace →"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to ClinicTurn?{" "}
        <Link href="/register" className="font-medium text-foreground hover:underline">
          Create your workspace
        </Link>
      </p>

      <DevCredentialsHelper onSelectRole={handleDevRoleSelect} mode="login" />
    </AuthFrame>
  );
}
