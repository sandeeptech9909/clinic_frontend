import { ResetPasswordForm } from "@/features/auth/reset-password-form";
import { skeletonClass } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Reset password",
};

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center p-6">
          <div className={cn(skeletonClass, "h-96 w-full max-w-md rounded-3xl")} />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
