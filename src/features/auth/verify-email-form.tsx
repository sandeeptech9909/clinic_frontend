"use client";

import { sessionQuery, verifyClinicEmail } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { AUTH_BTN, AuthFrame } from "./auth-frame";
import { SetupPasswordForm } from "./setup-flow";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function VerifyEmailForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = useSearchParams().get("token") ?? "";
  const [setupToken, setSetupToken] = useState("");
  const mutation = useMutation({
    mutationFn: () => verifyClinicEmail(token),
    onSuccess: async (result) => {
      if ("passwordRequired" in result) {
        setSetupToken(result.setupToken);
        return;
      }
      setToken(result.token);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      router.replace("/app");
    },
  });

  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    mutation.mutate();
  }, [token, mutation]);

  const message = mutation.error instanceof ApiError ? mutation.error.message : mutation.isError ? "Could not verify that email." : "";

  return (
    <AuthFrame>
      {setupToken ? (
        <>
          <h1 className="text-[32px] font-semibold leading-tight tracking-tight">Choose the clinic password</h1>
          <p className="mt-2 text-sm text-muted-foreground">The email is confirmed. This password opens the clinic desk.</p>
          <SetupPasswordForm setupToken={setupToken} />
        </>
      ) : (
        <>
          <h1 className="text-[32px] font-semibold leading-tight tracking-tight">Verify the clinic email</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mutation.isSuccess
              ? "Email confirmed. Choose a plan next, then add doctors from inside the desk."
              : "This confirms the clinic login. Doctor logins are created later."}
          </p>
          {!token ? (
            <p className="mt-8 text-sm text-muted-foreground">This link is missing a verification code.</p>
          ) : mutation.isPending ? (
            <p className="mt-8 text-sm text-muted-foreground">Checking the link…</p>
          ) : null}
          {message ? <div role="alert" className="mt-6 text-sm text-destructive">{message}</div> : null}
          <Link className={`${AUTH_BTN} mt-6`} href="/login">Go to sign in</Link>
        </>
      )}
    </AuthFrame>
  );
}
