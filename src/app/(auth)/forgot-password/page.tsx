import { ForgotPasswordForm } from "@/features/auth/forgot-password-form";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Forgot password",
};

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center p-6">
          <div className="skeleton h-96 w-full max-w-md rounded-3xl" />
        </div>
      }
    >
      <ForgotPasswordForm />
    </Suspense>
  );
}
