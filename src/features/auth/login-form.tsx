"use client";

import { deskEntryPath, login, sessionQuery } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { landingUrl } from "@/lib/apps";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Loader2 } from "lucide-react";
import { authButtonClass, OutlinedField, OutlinedInput, PasswordField } from "@/components/ui/outlined-field";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthAlert, AuthFrame, AuthHeading } from "./auth-frame";
import { authProblem, emailIssue } from "./auth-errors";
import { DevCredentialsHelper, type DevRoleCredential } from "./dev-credentials";

const REMEMBERED_EMAIL_KEY = "clinic-remembered-email";

type FieldKey = "email" | "password" | "form";

type FieldErrors = Partial<Record<FieldKey, string>> & { tone?: "error" | "warning"; credentials?: boolean };

function classifyLoginError(message: string): FieldErrors {
  const lower = message.toLowerCase();
  // The API never says which of the two is wrong, so neither do we: both boxes turn red.
  if (lower.includes("email or password is wrong")) {
    return { password: "Email and password don't match. Check for typos or Caps Lock, or reset your password.", credentials: true };
  }
  if (
    lower.includes("no account found for this email") ||
    lower.includes("email is not") ||
    lower.includes("unknown email") ||
    lower.includes("not registered")
  ) {
    return { email: "No account found for this email." };
  }
  if (lower.includes("password is wrong") || lower.includes("wrong password") || lower.includes("incorrect password")) {
    return { password: "That password is not right. Check Caps Lock, or reset it." };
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
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  /** A box is checked once the person leaves it, and every box once they try to sign in. */
  const [touched, setTouched] = useState<{ email: boolean; password: boolean }>({ email: false, password: false });
  const [finishEmail, setFinishEmail] = useState("");
  const [needsPlanHelp, setNeedsPlanHelp] = useState(false);
  /** A dental lab whose trial or plan ended: pay online from here, no sign-in needed. */
  const [payLinks, setPayLinks] = useState<{ monthly: string; yearly: string; monthlyPrice: number; annualPrice: number } | null>(null);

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
      if (!prev[field] && !prev.form && !prev.credentials) return prev;
      const next = { ...prev };
      delete next[field];
      if (field !== "form") {
        delete next.form;
        delete next.credentials;
        delete next.tone;
      }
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
      // Rate limit, no internet, server down: a "wait" message, never "your password is wrong".
      if (reason instanceof ApiError && (reason.status === 429 || reason.status === 0 || reason.status === 408 || reason.status >= 500)) {
        const problem = authProblem(reason, "", "sign-in");
        setFinishEmail("");
        setPayLinks(null);
        setNeedsPlanHelp(false);
        setErrors({ form: problem.message, tone: problem.tone });
        return;
      }
      const message = authProblem(reason, "Could not sign in. Check your email and password.").message;
      if (message.includes("Finish clinic setup") || message.includes("Verify the clinic email")) {
        setFinishEmail(email.trim().toLowerCase());
      } else {
        setFinishEmail("");
      }
      const details = reason instanceof ApiError && reason.code === "plan_payment_required" ? reason.details : undefined;
      setPayLinks(
        details && typeof details.payMonthlyUrl === "string" && typeof details.payYearlyUrl === "string"
          ? { monthly: details.payMonthlyUrl, yearly: details.payYearlyUrl, monthlyPrice: Number(details.monthly) || 1500, annualPrice: Number(details.annual) || 15000 }
          : null,
      );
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
    setTouched({ email: true, password: true });
    const next: FieldErrors = {};
    const emailProblem = emailIssue(email);
    if (emailProblem) next.email = emailProblem;
    if (!password) next.password = "Enter your password.";
    if (next.email || next.password) {
      setErrors(next);
      document.getElementById(next.email ? "login-email" : "login-password")?.focus();
      return;
    }
    // Keep what was typed tidy: no stray spaces from a paste.
    if (email !== email.trim()) setEmail(email.trim());
    setErrors({});
    mutation.mutate();
  };

  const emailInvalid = Boolean(errors.email);

  /** Once a box was left, it re-checks while typing so the red goes away the moment it is fixed. */
  const recheckEmail = (value: string) =>
    setErrors((prev) => {
      const next = { ...prev, email: emailIssue(value) ?? undefined };
      delete next.form;
      delete next.credentials;
      return next;
    });

  return (
    <AuthFrame>
      <AuthHeading title="Welcome back." lead="Your clinic day, right where you left it. Sign in to your workspace." />

      <form className="mt-8 flex flex-col gap-5" onSubmit={handleSubmit} noValidate>
        <OutlinedField id="login-email" label="Work email" error={errors.email} invalid={errors.credentials}>
          <OutlinedInput
            id="login-email"
            value={email}
            type="email"
            placeholder="you@clinic.com"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={emailInvalid || errors.credentials}
            aria-describedby={emailInvalid ? "login-email-error" : undefined}
            onChange={(e) => {
              setEmail(e.target.value);
              if (touched.email) recheckEmail(e.target.value);
              else clearField("email");
            }}
            onBlur={() => {
              // An empty box that was only passed through is not an error yet.
              if (!email && !touched.password) return;
              setTouched((prev) => ({ ...prev, email: true }));
              recheckEmail(email);
            }}
            maxLength={254}
            required
          />
        </OutlinedField>

        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={(value) => {
            setPassword(value);
            if (touched.password && !value) setErrors((prev) => ({ ...prev, password: "Enter your password." }));
            else clearField("password");
          }}
          onBlur={() => {
            if (!password && !touched.password) return;
            setTouched((prev) => ({ ...prev, password: true }));
            if (!password) setErrors((prev) => ({ ...prev, password: "Enter your password." }));
          }}
          error={errors.password}
        />

        <div className="flex items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="size-4 rounded border-border accent-[var(--primary)]"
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
          <AuthAlert tone={errors.tone}>
            {errors.form}
            {finishEmail ? (
              <Link
                className="mt-2 block font-semibold text-foreground underline"
                href={`/register?resume=${encodeURIComponent(finishEmail)}`}
              >
                Continue on the registration page
              </Link>
            ) : null}
            {payLinks ? (
              <span className="mt-3 flex flex-col gap-2 sm:flex-row">
                <a className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground" href={payLinks.yearly}>
                  Pay ₹{payLinks.annualPrice.toLocaleString("en-IN")} for a year
                </a>
                <a className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-semibold text-foreground" href={payLinks.monthly}>
                  Pay ₹{payLinks.monthlyPrice.toLocaleString("en-IN")} for a month
                </a>
              </span>
            ) : null}
            {needsPlanHelp && !payLinks ? (
              <a
                className="mt-2 block font-semibold text-foreground underline"
                href={`${landingUrl().replace(/\/$/, "")}/#contact`}
                target="_blank"
                rel="noreferrer"
              >
                Contact ClinicTurn admin
              </a>
            ) : null}
          </AuthAlert>
        ) : null}

        <button className={authButtonClass} type="submit" disabled={mutation.isPending} aria-busy={mutation.isPending}>
          {mutation.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {mutation.isPending ? "Signing in…" : "Sign in to your workspace"}
          {mutation.isPending ? null : <ArrowRight className="size-4" />}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to ClinicTurn?{" "}
        <Link href="/register" className="font-semibold text-primary hover:underline">
          Create an account
        </Link>
      </p>

      <DevCredentialsHelper onSelectRole={handleDevRoleSelect} mode="login" />
    </AuthFrame>
  );
}
