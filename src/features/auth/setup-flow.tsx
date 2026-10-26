"use client";

import { resendVerification, sessionQuery, setupPassword, verifyClinicCode } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AUTH_BTN, AUTH_FIELD } from "./auth-frame";

export function SetupFlow({
  email,
  clinicName,
  emailSent = true,
  sendOnOpen = false,
  embedded = false,
  onPhase,
}: {
  email: string;
  clinicName?: string;
  emailSent?: boolean;
  sendOnOpen?: boolean;
  embedded?: boolean;
  onPhase?: (phase: "code" | "password") => void;
}) {
  const [setupToken, setSetupToken] = useState("");
  const opened = useRef(false);

  useEffect(() => {
    if (!sendOnOpen || opened.current) return;
    opened.current = true;
    void resendVerification(email).catch(() => undefined);
  }, [email, sendOnOpen]);

  useEffect(() => {
    onPhase?.(setupToken ? "password" : "code");
  }, [onPhase, setupToken]);

  if (setupToken) {
    return (
      <>
        {embedded ? null : (
          <>
            <h1 className="text-[32px] font-semibold leading-tight tracking-tight">Choose the clinic password</h1>
            <p className="mt-2 text-sm text-muted-foreground">The code matched {email}. This password opens the clinic desk.</p>
          </>
        )}
        <SetupPasswordForm setupToken={setupToken} />
      </>
    );
  }

  return (
    <>
      {embedded ? null : (
        <>
          <h1 className="text-[32px] font-semibold leading-tight tracking-tight">Enter the 6-digit code</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sent to <strong className="font-medium text-foreground">{email}</strong>
            {clinicName ? <> for {clinicName}</> : null}.
            {emailSent ? " It expires in 15 minutes." : " Send a new code if the last one did not arrive."}
          </p>
        </>
      )}
      <CodeStep email={email} onPasswordRequired={setSetupToken} />
    </>
  );
}

function CodeStep({ email, onPasswordRequired }: { email: string; onPasswordRequired: (token: string) => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [wait, setWait] = useState(0);
  const boxes = useRef<Array<HTMLInputElement | null>>([]);
  const verify = useMutation({
    mutationFn: (code: string) => verifyClinicCode(email, code),
    onSuccess: async (result) => {
      if ("passwordRequired" in result) {
        onPasswordRequired(result.setupToken);
        return;
      }
      setToken(result.token);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      router.replace("/app");
    },
    onError: (reason) => {
      setDigits(["", "", "", "", "", ""]);
      setError(reason instanceof ApiError ? reason.message : "That code is not correct.");
      boxes.current[0]?.focus();
    },
  });

  useEffect(() => {
    const timer = window.setTimeout(() => boxes.current[0]?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((current) => current - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  function commit(next: string[]) {
    setDigits(next);
    setError("");
    const code = next.join("");
    if (code.length === 6 && !verify.isPending) verify.mutate(code);
  }

  function write(index: number, raw: string) {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }
    const next = [...digits];
    clean.slice(0, 6 - index).split("").forEach((char, offset) => {
      next[index + offset] = char;
    });
    boxes.current[Math.min(index + clean.length, 5)]?.focus();
    commit(next);
  }

  return (
    <form className="mt-8" onSubmit={(event) => { event.preventDefault(); const code = digits.join(""); if (code.length === 6) verify.mutate(code); }}>
      <div className="flex justify-between gap-2" onPaste={(event) => { event.preventDefault(); write(0, event.clipboardData.getData("text")); }}>
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(node) => { boxes.current[index] = node; }}
            className={`h-16 w-full rounded-2xl border bg-background text-center text-2xl font-semibold tracking-wide outline-none transition-colors focus:border-[#0f766e] focus:ring-2 focus:ring-[#0f766e]/20 ${digit ? "border-[#0f766e]" : "border-border"}`}
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            aria-label={`Digit ${index + 1}`}
            maxLength={1}
            value={digit}
            disabled={verify.isPending}
            onChange={(event) => write(index, event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Backspace" && !digits[index] && index > 0) boxes.current[index - 1]?.focus();
            }}
          />
        ))}
      </div>
      {error ? <p role="alert" className="mt-4 text-sm text-destructive">{error}</p> : null}
      {note ? <p className="mt-4 text-sm text-muted-foreground">{note}</p> : null}
      <button className={`${AUTH_BTN} mt-6`} type="submit" disabled={verify.isPending || digits.join("").length < 6}>
        {verify.isPending ? "Checking the code…" : "Verify and continue"}
      </button>
      <button
        className="mt-3 text-sm font-medium text-[#0f766e] disabled:opacity-50"
        type="button"
        disabled={wait > 0}
        onClick={async () => {
          setError("");
          setNote("");
          try {
            const result = await resendVerification(email);
            setWait(30);
            setNote(result.sent === false ? "That inbox did not accept the code. Check the clinic email and try again. If the password is already set, sign in." : "A new code is on its way.");
          } catch {
            setNote("The code email could not be sent. Try again in a moment.");
          }
        }}
      >
        {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
      </button>
    </form>
  );
}

export function SetupPasswordForm({ setupToken }: { setupToken: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => setupPassword(setupToken, password),
    onSuccess: async (result) => {
      setToken(result.token);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      router.replace("/app");
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not save that password."),
  });

  return (
    <form
      className="mt-8 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError("");
        if (password.length < 8) return setError("Password must be at least 8 characters.");
        if (password !== confirm) return setError("Passwords do not match.");
        save.mutate();
      }}
    >
      <div>
        <label htmlFor="setup-password" className="mb-2 block text-sm text-muted-foreground">Password</label>
        <div className="relative">
          <input id="setup-password" className={`${AUTH_FIELD} pr-12`} type={show ? "text" : "password"} value={password} autoComplete="new-password" placeholder="At least 8 characters" minLength={8} onChange={(event) => setPassword(event.target.value)} required />
          <button type="button" className="auth-password-button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>{show ? <EyeOff size={17} /> : <Eye size={17} />}</button>
        </div>
      </div>
      <div>
        <label htmlFor="setup-confirm" className="mb-2 block text-sm text-muted-foreground">Confirm password</label>
        <input id="setup-confirm" className={AUTH_FIELD} type={show ? "text" : "password"} value={confirm} autoComplete="new-password" placeholder="Re-enter your password" onChange={(event) => setConfirm(event.target.value)} required />
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <button className={AUTH_BTN} type="submit" disabled={save.isPending}>{save.isPending ? "Saving password…" : "Save password and open the clinic"}</button>
    </form>
  );
}
