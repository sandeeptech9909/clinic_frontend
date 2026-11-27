import { VerifyEmailForm } from "@/features/auth/verify-email-form";
import { skeletonClass } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Suspense } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verify email",
};

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="flex min-h-dvh items-center justify-center p-6"><div className={cn(skeletonClass, "h-96 w-full max-w-md rounded-3xl")} /></div>}>
      <VerifyEmailForm />
    </Suspense>
  );
}
