"use client";

import { login, resendVerification, sessionQuery } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AUTH_BTN, AUTH_FIELD, AuthFrame } from "./auth-frame";
import { DevCredentialsHelper, type DevRoleCredential } from "./dev-credentials";

const REMEMBERED_EMAIL_KEY = "clinic-remembered-email";

export function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState("");
  const [resent, setResent] = useState("");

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

  const mutation = useMutation({
    mutationFn: () => login(email.trim().toLowerCase(), password),
    onSuccess: async (result) => {
      if (result.staff.role === "superadmin") {
        setError("This portal is for clinic staff. Superadmin uses a separate console.");
        return;
      }
      try {
        if (rememberMe) window.localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim().toLowerCase());
        else window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      } catch {
        // ignore storage errors
      }
      setToken(result.token);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      router.replace("/app");
    },
    onError: (reason) => {
      setError(
        reason instanceof ApiError
          ? reason.message
          : "Invalid email or password. Please verify your credentials.",
      );
    },
  });

  const handleDevRoleSelect = (role: DevRoleCredential) => {
    setEmail(role.email);
    setPassword(role.password);
    setError("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.trim()) return setError("Enter your staff email.");
    if (!password) return setError("Enter your password.");
    mutation.mutate();
  };

  return (
    <AuthFrame>
      <h1 className="text-[32px] font-semibold leading-tight tracking-tight">Welcome back.</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your clinic day, right where you left it. Sign in to your workspace.
      </p>

      <form className="mt-8 space-y-4" onSubmit={handleSubmit}>
        <div>
          <label htmlFor="login-email" className="mb-2 block text-sm text-muted-foreground">Work email</label>
          <input
            className={AUTH_FIELD}
            id="login-email"
            value={email}
            type="email"
            placeholder="you@clinic.com"
            autoComplete="username"
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div>
          <label htmlFor="login-password" className="mb-2 block text-sm text-muted-foreground">Password</label>
          <div className="relative">
            <input
              className={`${AUTH_FIELD} pr-11`}
              id="login-password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              value={password}
              autoComplete="current-password"
              onChange={(e) => setPassword(e.target.value)}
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
          <Link href="/forgot-password" className="text-sm text-primary hover:underline">
            Forgot password?
          </Link>
        </div>

        {error ? (
          <div role="alert" className="rounded-lg bg-destructive/8 px-3 py-2 text-xs font-medium text-destructive">
            {error}
            {error.includes("Verify the clinic email") ? (
              <button
                className="mt-2 block font-semibold text-foreground underline"
                type="button"
                onClick={async () => {
                  setResent("");
                  try {
                    const result = await resendVerification(email.trim().toLowerCase());
                    setResent(
                      result.sent === false
                        ? "The mail could not be sent. Sign in again — the clinic email can still open the desk."
                        : "A new verification link is on its way to the clinic email.",
                    );
                  } catch {
                    setResent("Could not send a new link just now.");
                  }
                }}
              >
                Send a new verification link
              </button>
            ) : null}
          </div>
        ) : null}
        {resent ? <p className="text-xs text-muted-foreground">{resent}</p> : null}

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
