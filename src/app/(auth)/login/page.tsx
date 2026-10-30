import { LoginForm } from "@/features/auth/login-form";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center p-6">
          <div className="skeleton h-72 w-full max-w-[400px] rounded-xl" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
