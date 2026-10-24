import { ResetPasswordForm } from "@/features/auth/reset-password-form";
import { Suspense } from "react";

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center p-6">
          <div className="skeleton h-96 w-full max-w-md rounded-3xl" />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
